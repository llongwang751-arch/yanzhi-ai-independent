const progressiveStates = new WeakMap();
let progressiveObserver = null;
const viewportRenderStates = new WeakMap();
let viewportRenderObserver = null;
let viewportSizeObserver = null;

function scheduleFrame(callback) {
  const schedule = globalThis.requestAnimationFrame || ((fn) => globalThis.setTimeout(fn, 0));
  schedule(callback);
}

function invokeLoadMore(state) {
  if (!state || state.pending || typeof state.loadMore !== 'function') return;
  state.pending = true;
  scheduleFrame(() => {
    if (!state.element?.isConnected) {
      state.pending = false;
      return;
    }
    const loaded = state.loadMore();
    scheduleFrame(() => {
      state.pending = false;
      if (loaded !== true || !state.element?.isConnected || !progressiveObserver) return;
      // Re-observing emits a fresh intersection state after Vue moves the sentinel.
      progressiveObserver.unobserve(state.element);
      progressiveObserver.observe(state.element);
    });
  });
}

function ensureObserver() {
  if (progressiveObserver || typeof IntersectionObserver === 'undefined') return progressiveObserver;
  progressiveObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      invokeLoadMore(progressiveStates.get(entry.target));
    }
  }, { rootMargin: '700px 0px 700px 0px', threshold: 0.01 });
  return progressiveObserver;
}

export function createProgressiveRenderDirective() {
  return {
    mounted(element, binding) {
      const state = {
        element,
        loadMore: binding.value,
        pending: false,
      };
      progressiveStates.set(element, state);
      const observer = ensureObserver();
      if (observer) observer.observe(element);
      else invokeLoadMore(state);
    },
    updated(element, binding) {
      const state = progressiveStates.get(element);
      if (state) state.loadMore = binding.value;
    },
    beforeUnmount(element) {
      progressiveObserver?.unobserve(element);
      progressiveStates.delete(element);
    },
  };
}

function measuredElementHeight(element, entry) {
  const entryHeight = Number(entry?.boundingClientRect?.height) || 0;
  if (entryHeight > 0) return Math.ceil(entryHeight);
  const rectHeight = Number(element?.getBoundingClientRect?.().height) || 0;
  if (rectHeight > 0) return Math.ceil(rectHeight);
  const offsetHeight = Number(element?.offsetHeight) || 0;
  return Math.ceil(offsetHeight);
}

function viewportHeight(state, entry) {
  if (state.height > 0) return state.height;
  // Observer snapshots are delivered after layout. Reading the live rectangle
  // here would force the entire large grid to lay out again inside this frame.
  const entryHeight = Number(entry?.boundingClientRect?.height) || 0;
  if (entryHeight > 0) return Math.ceil(entryHeight);
  return viewportSizeObserver ? 0 : measuredElementHeight(state.element);
}

function ensureViewportSizeObserver() {
  if (viewportSizeObserver || typeof ResizeObserver === 'undefined') return viewportSizeObserver;
  viewportSizeObserver = new ResizeObserver(entries => {
    for (const entry of entries) {
      const state = viewportRenderStates.get(entry.target);
      if (!state) continue;
      const borderBox = entry.borderBoxSize?.[0] || entry.borderBoxSize;
      const height = Number(borderBox?.blockSize) || 0;
      if (height <= 0) continue;
      state.height = Math.ceil(height);
      if (state.binding?.active === true) measureViewportLater(state);
    }
  });
  return viewportSizeObserver;
}

function hasProtectedMedia(element) {
  const doc = element?.ownerDocument || globalThis.document;
  return [doc?.fullscreenElement, doc?.pictureInPictureElement].some(media => media && element?.contains?.(media));
}

const protectedViewportStates = new Set();
const pendingHeightMeasurements = new Set();
let heightMeasurementScheduled = false;
function measureViewportLater(state) {
  pendingHeightMeasurements.add(state);
  if (heightMeasurementScheduled) return;
  heightMeasurementScheduled = true;
  scheduleFrame(() => {
    heightMeasurementScheduled = false;
    const readings = [];
    for (const pending of pendingHeightMeasurements) {
      if (viewportRenderStates.get(pending.element) !== pending || pending.binding?.active !== true) continue;
      const height = viewportSizeObserver ? viewportHeight(pending) : measuredElementHeight(pending.element);
      if (height > 0) pending.height = height;
      if (height > 0) readings.push([pending.binding, height]);
    }
    pendingHeightMeasurements.clear();
    // Read layout first, then update reactive heights once per animation frame.
    for (const [binding, height] of readings) binding.rememberHeight?.(height);
  });
}

function ensureViewportRenderObserver() {
  if (viewportRenderObserver || typeof IntersectionObserver === 'undefined') return viewportRenderObserver;
  const releaseProtected = () => {
    for (const state of protectedViewportStates) {
      if (hasProtectedMedia(state.element)) continue;
      protectedViewportStates.delete(state);
      if (viewportRenderStates.get(state.element) === state && state.intersecting === false) {
        viewportRenderObserver.unobserve(state.element);
        viewportRenderObserver.observe(state.element);
      }
    }
  };
  globalThis.document?.addEventListener?.('fullscreenchange', releaseProtected, true);
  globalThis.document?.addEventListener?.('leavepictureinpicture', releaseProtected, true);
  viewportRenderObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const state = viewportRenderStates.get(entry.target);
      if (!state) continue;
      state.intersecting = entry.isIntersecting;
      const entryHeight = Number(entry.boundingClientRect?.height) || 0;
      if (entryHeight > 0) state.height = Math.ceil(entryHeight);
      const binding = state.binding || {};
      if (entry.isIntersecting) {
        queueViewportActivation(state);
        measureViewportLater(state);
        continue;
      }
      if (binding.active !== true || binding.pinned === true) continue;
      // Defer unloading by one frame so a synchronous state change (for example
      // clicking video generation) can pin the card before this stale observer
      // entry removes its contents.
      scheduleFrame(() => {
        const currentState = viewportRenderStates.get(entry.target);
        const current = currentState?.binding;
        if (currentState !== state || currentState.intersecting !== false || current?.active !== true || current?.pinned === true) return;
        if (hasProtectedMedia(state.element)) { protectedViewportStates.add(state); return; }
        current.deactivate?.(viewportHeight(state, entry));
      });
    }
  }, { rootMargin: '2400px 0px 2400px 0px', threshold: 0 });
  return viewportRenderObserver;
}

// 快速滚动会让大量卡片在同一帧内激活挂载，单个长任务把主线程堵住（大分镜下
// 可达秒级）。这里把激活分散到多个帧，每帧预算 8ms，滚动保持跟手。
const viewportActivationQueue = [];
const viewportActivationQueued = new Set();
let viewportActivationFlushing = false;
function queueViewportActivation(state) {
  if (viewportActivationQueued.has(state) || state.binding?.active === true) return;
  viewportActivationQueued.add(state);
  viewportActivationQueue.push(state);
  if (viewportActivationFlushing) return;
  viewportActivationFlushing = true;
  const step = () => {
    const startedAt = Date.now();
    let activated = 0;
    // Vue renders after these cheap assignments; a time budget alone can queue
    // hundreds of expensive mounts in one flush. Bound the number per frame.
    while (viewportActivationQueue.length && activated < 2 && Date.now() - startedAt < 8) {
      const pending = viewportActivationQueue.shift();
      viewportActivationQueued.delete(pending);
      if (viewportRenderStates.get(pending.element) !== pending || !pending.element.isConnected) continue;
      // 出队时可能已经滚走：只激活仍然相交的卡片
      if (pending.intersecting === false) continue;
      if (pending.binding?.active === true) continue;
      pending.binding?.activate?.();
      activated++;
    }
    if (viewportActivationQueue.length) scheduleFrame(step);
    else viewportActivationFlushing = false;
  };
  scheduleFrame(step);
}

// Keeps only near-viewport card contents mounted. The wrapper remains in flow at
// its measured height, so window scrolling and deep shot jumps stay stable.
export function createViewportRenderDirective() {
  return {
    mounted(element, binding) {
      const state = { element, binding: binding.value || {}, intersecting: null, height: 0 };
      viewportRenderStates.set(element, state);
      ensureViewportSizeObserver()?.observe(element, { box: 'border-box' });
      const observer = ensureViewportRenderObserver();
      if (observer) observer.observe(element);
      else state.binding.activate?.();
    },
    updated(element, binding) {
      const state = viewportRenderStates.get(element);
      if (!state) return;
      const wasPinned = state.binding?.pinned === true;
      state.binding = binding.value || {};
      if (state.intersecting === true && state.binding.active !== true) queueViewportActivation(state);
      if (wasPinned && state.binding.pinned !== true && state.intersecting === false && state.binding.active === true) {
        scheduleFrame(() => {
          const currentState = viewportRenderStates.get(element);
          const current = currentState?.binding;
          if (currentState !== state || currentState.intersecting !== false || current?.pinned === true || current?.active !== true) return;
          if (hasProtectedMedia(element)) { protectedViewportStates.add(state); return; }
          current.deactivate?.(viewportHeight(state));
        });
      }
    },
    beforeUnmount(element) {
      viewportRenderObserver?.unobserve(element);
      viewportSizeObserver?.unobserve(element);
      protectedViewportStates.delete(viewportRenderStates.get(element));
      pendingHeightMeasurements.delete(viewportRenderStates.get(element));
      viewportRenderStates.delete(element);
    },
  };
}
