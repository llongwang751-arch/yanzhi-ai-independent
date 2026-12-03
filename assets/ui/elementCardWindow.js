// Keep lightweight wrappers for scroll geometry; mount editors only nearby.
export function createElementCardWindow({ reactive }) {
  const states = reactive(new Map());
  const active = (element, index) => states.get(element)?.active ?? index < 8;
  const height = element => states.get(element)?.height || 560;
  const update = (element, value, measured = 0) => {
    const nextHeight = measured > 0 ? measured : height(element);
    const previous = states.get(element);
    if (previous?.active === value && previous.height === nextHeight) return;
    states.set(element, { active: value, height: nextHeight });
  };
  return {
    active,
    style: (element, index) => active(element, index) ? null : { minHeight: `${height(element)}px` },
    binding: (element, index, pinned = false) => ({
      active: active(element, index), pinned,
      activate: () => update(element, true),
      deactivate: measured => update(element, false, measured),
      rememberHeight: measured => update(element, active(element, index), measured),
    }),
    reset: () => states.clear(),
  };
}
