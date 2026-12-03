// Compiled from the authorized workspace video overview templates.
export const dialogRender=(function(Vue){
const { createCommentVNode: _createCommentVNode, createElementVNode: _createElementVNode, toDisplayString: _toDisplayString, openBlock: _openBlock, createElementBlock: _createElementBlock, resolveComponent: _resolveComponent, createVNode: _createVNode, withCtx: _withCtx, createTextVNode: _createTextVNode, renderList: _renderList, Fragment: _Fragment, createBlock: _createBlock, resolveDirective: _resolveDirective, withDirectives: _withDirectives } = Vue

const _hoisted_1 = { class: "video-overview-shell" }
const _hoisted_2 = { class: "video-overview-head" }
const _hoisted_3 = { class: "video-overview-summary" }
const _hoisted_4 = { key: 0 }
const _hoisted_5 = { key: 1 }
const _hoisted_6 = { class: "video-overview-head-actions" }
const _hoisted_7 = {
  key: 0,
  class: "video-overview-empty"
}
const _hoisted_8 = {
  key: 1,
  class: "video-overview-grid"
}
const _hoisted_9 = {
  key: 0,
  class: "video-overview-load-more",
  "aria-hidden": "true"
}

return function render(_ctx, _cache) {
  const _component_Camera = _resolveComponent("Camera")
  const _component_el_icon = _resolveComponent("el-icon")
  const _component_el_button = _resolveComponent("el-button")
  const _component_Film = _resolveComponent("Film")
  const _component_el_radio_button = _resolveComponent("el-radio-button")
  const _component_el_radio_group = _resolveComponent("el-radio-group")
  const _component_VideoPlay = _resolveComponent("VideoPlay")
  const _component_video_overview_card = _resolveComponent("video-overview-card")
  const _component_Loading = _resolveComponent("Loading")
  const _component_el_dialog = _resolveComponent("el-dialog")
  const _directive_progressive_render = _resolveDirective("progressive-render")

  return (_openBlock(), _createElementBlock(_Fragment, null, [
    _createCommentVNode(" 本集视频总览：集中查看已出片视频，避免在长分镜列表中逐个寻找。 "),
    _createVNode(_component_el_dialog, {
      modelValue: _ctx.videoOverviewDialog.visible,
      "onUpdate:modelValue": $event => ((_ctx.videoOverviewDialog.visible) = $event),
      title: '视频总览 · 第 ' + _ctx.sbEpisodeId + ' 集',
      width: "min(1180px, calc(100vw - 48px))",
      "destroy-on-close": "",
      class: "storyboard-video-overview-dialog",
      "append-to-body": "",
      onOpened: _ctx.scrollVideoOverviewToAnchor,
      onClosed: _ctx.finished
    }, {
      footer: _withCtx(() => [
        _createVNode(_component_el_button, { onClick: _ctx.closeVideoOverview }, {
          default: _withCtx(() => [...(_cache[4] || (_cache[4] = [
            _createTextVNode("关闭", -1 /* CACHED */)
          ]))]),
          _: 1 /* STABLE */
        }, 8 /* PROPS */, ["onClick"])
      ]),
      default: _withCtx(() => [
        _createElementVNode("div", _hoisted_1, [
          _createElementVNode("header", _hoisted_2, [
            _createElementVNode("div", _hoisted_3, [
              _cache[0] || (_cache[0] = _createElementVNode("strong", null, "本集视频", -1 /* CACHED */)),
              _createElementVNode("span", null, "已出片 " + _toDisplayString(_ctx.videoOverviewDoneCount) + " / " + _toDisplayString(_ctx.currentShots.length), 1 /* TEXT */),
              (_ctx.videoOverviewPendingCount)
                ? (_openBlock(), _createElementBlock("span", _hoisted_4, "生成中 " + _toDisplayString(_ctx.videoOverviewPendingCount), 1 /* TEXT */))
                : _createCommentVNode("v-if", true),
              (_ctx.videoOverviewMissingCount)
                ? (_openBlock(), _createElementBlock("span", _hoisted_5, "未生成 " + _toDisplayString(_ctx.videoOverviewMissingCount), 1 /* TEXT */))
                : _createCommentVNode("v-if", true)
            ]),
            _createElementVNode("div", _hoisted_6, [
              _createVNode(_component_el_button, {
                class: "material-screenshot-entry",
                size: "small",
                onClick: _ctx.openMaterialScreenshots
              }, {
                default: _withCtx(() => [
                  _createVNode(_component_el_icon, null, {
                    default: _withCtx(() => [
                      _createVNode(_component_Camera)
                    ]),
                    _: 1 /* STABLE */
                  }),
                  _cache[1] || (_cache[1] = _createTextVNode("一键截图", -1 /* CACHED */))
                ]),
                _: 1 /* STABLE */
              }, 8 /* PROPS */, ["onClick"]),
              _createVNode(_component_el_button, {
                size: "small",
                type: "primary",
                plain: "",
                loading: _ctx.batchVideoRunning,
                disabled: _ctx.batchVideoRunning || !_ctx.videoOverviewMissingCount,
                onClick: _ctx.generateAllShotVideos,
                title: "只提交当前集还没有视频的镜头，已生成或已提交的镜头自动跳过"
              }, {
                default: _withCtx(() => [
                  _createVNode(_component_el_icon, null, {
                    default: _withCtx(() => [
                      _createVNode(_component_Film)
                    ]),
                    _: 1 /* STABLE */
                  }),
                  _createElementVNode("span", null, "生成未生成视频 " + _toDisplayString(_ctx.videoOverviewMissingCount), 1 /* TEXT */)
                ]),
                _: 1 /* STABLE */
              }, 8 /* PROPS */, ["loading", "disabled", "onClick"]),
              _createVNode(_component_el_radio_group, {
                modelValue: _ctx.videoOverviewDialog.filter,
                "onUpdate:modelValue": $event => ((_ctx.videoOverviewDialog.filter) = $event),
                size: "small",
                "aria-label": "视频总览筛选"
              }, {
                default: _withCtx(() => [
                  _createVNode(_component_el_radio_button, {
                    label: "all",
                    "data-ed-video-filter": "all"
                  }, {
                    default: _withCtx(() => [
                      _createTextVNode("全部 " + _toDisplayString(_ctx.currentShots.length), 1 /* TEXT */)
                    ]),
                    _: 1 /* STABLE */
                  }),
                  _createVNode(_component_el_radio_button, {
                    label: "recent",
                    "data-ed-video-filter": "recent",
                    disabled: !_ctx.videoOverviewRecentCount
                  }, {
                    default: _withCtx(() => [
                      _createTextVNode("刚刚生成 " + _toDisplayString(_ctx.videoOverviewRecentCount), 1 /* TEXT */)
                    ]),
                    _: 1 /* STABLE */
                  }, 8 /* PROPS */, ["disabled"]),
                  _createVNode(_component_el_radio_button, {
                    label: "done",
                    "data-ed-video-filter": "done"
                  }, {
                    default: _withCtx(() => [
                      _createTextVNode("已出片 " + _toDisplayString(_ctx.videoOverviewDoneCount), 1 /* TEXT */)
                    ]),
                    _: 1 /* STABLE */
                  }),
                  _createVNode(_component_el_radio_button, {
                    label: "pending",
                    "data-ed-video-filter": "pending"
                  }, {
                    default: _withCtx(() => [
                      _createTextVNode("生成中 " + _toDisplayString(_ctx.videoOverviewPendingCount), 1 /* TEXT */)
                    ]),
                    _: 1 /* STABLE */
                  }),
                  _createVNode(_component_el_radio_button, {
                    label: "missing",
                    "data-ed-video-filter": "missing"
                  }, {
                    default: _withCtx(() => [
                      _createTextVNode("未生成 " + _toDisplayString(_ctx.videoOverviewMissingCount), 1 /* TEXT */)
                    ]),
                    _: 1 /* STABLE */
                  }),
                  _createVNode(_component_el_radio_button, {
                    label: "attention",
                    "data-ed-video-filter": "attention",
                    disabled: !_ctx.videoOverviewAttentionCount && _ctx.videoOverviewDialog.filter !== 'attention'
                  }, {
                    default: _withCtx(() => [
                      _createTextVNode("待处理 " + _toDisplayString(_ctx.videoOverviewAttentionCount), 1 /* TEXT */)
                    ]),
                    _: 1 /* STABLE */
                  }, 8 /* PROPS */, ["disabled"])
                ]),
                _: 1 /* STABLE */
              }, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue"])
            ])
          ]),
          (!_ctx.videoOverviewShots.length)
            ? (_openBlock(), _createElementBlock("div", _hoisted_7, [
                _createVNode(_component_el_icon, null, {
                  default: _withCtx(() => [
                    _createVNode(_component_VideoPlay)
                  ]),
                  _: 1 /* STABLE */
                }),
                _cache[2] || (_cache[2] = _createElementVNode("strong", null, "当前筛选下没有视频", -1 /* CACHED */)),
                _cache[3] || (_cache[3] = _createElementVNode("span", null, "切换筛选条件，或先提交本集视频生成任务。", -1 /* CACHED */))
              ]))
            : (_openBlock(), _createElementBlock("div", _hoisted_8, [
                (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.videoOverviewRenderedShots, (shot, position) => {
                  return (_openBlock(), _createBlock(_component_video_overview_card, {
                    key: 'overview:' + _ctx.sbEpisodeId + ':' + shot.no,
                    shot: shot,
                    position: position
                  }, null, 8 /* PROPS */, ["shot", "position"]))
                }), 128 /* KEYED_FRAGMENT */)),
                (_ctx.videoOverviewHasMore)
                  ? _withDirectives((_openBlock(), _createElementBlock("div", _hoisted_9, [
                      _createVNode(_component_el_icon, { class: "is-loading" }, {
                        default: _withCtx(() => [
                          _createVNode(_component_Loading)
                        ]),
                        _: 1 /* STABLE */
                      })
                    ])), [
                      [_directive_progressive_render, _ctx.loadMoreVideoOverviewShots]
                    ])
                  : _createCommentVNode("v-if", true)
              ]))
        ])
      ]),
      _: 1 /* STABLE */
    }, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue", "title", "onOpened", "onClosed"])
  ], 2112 /* STABLE_FRAGMENT, DEV_ROOT_FRAGMENT */))
}
})(window.Vue);
export const cardRender=(function(Vue){
const { withModifiers: _withModifiers, openBlock: _openBlock, createElementBlock: _createElementBlock, createCommentVNode: _createCommentVNode, resolveComponent: _resolveComponent, createVNode: _createVNode, withCtx: _withCtx, toDisplayString: _toDisplayString, createElementVNode: _createElementVNode, normalizeClass: _normalizeClass, createTextVNode: _createTextVNode, createBlock: _createBlock, Fragment: _Fragment, normalizeStyle: _normalizeStyle, resolveDirective: _resolveDirective, withDirectives: _withDirectives } = Vue

const _hoisted_1 = ["data-video-overview-shot-no"]
const _hoisted_2 = { class: "video-overview-media" }
const _hoisted_3 = ["src", "aria-label", "onDragstart", "onClick"]
const _hoisted_4 = {
  key: 1,
  class: "video-overview-placeholder"
}
const _hoisted_5 = { class: "video-overview-index" }
const _hoisted_6 = { class: "video-overview-item-body" }
const _hoisted_7 = ["title"]
const _hoisted_8 = { class: "video-overview-item-meta" }
const _hoisted_9 = { class: "video-overview-item-actions" }

return function render(_ctx, _cache) {
  const _component_VideoCamera = _resolveComponent("VideoCamera")
  const _component_el_icon = _resolveComponent("el-icon")
  const _component_Clock = _resolveComponent("Clock")
  const _component_Aim = _resolveComponent("Aim")
  const _component_el_button = _resolveComponent("el-button")
  const _component_WarningFilled = _resolveComponent("WarningFilled")
  const _component_RefreshRight = _resolveComponent("RefreshRight")
  const _component_VideoPlay = _resolveComponent("VideoPlay")
  const _directive_viewport_render = _resolveDirective("viewport-render")

  return _withDirectives((_openBlock(), _createElementBlock("article", {
    class: _normalizeClass(['video-overview-item', { 'needs-attention': _ctx.isShotAttentionMarked(_ctx.shot), 'is-open-anchor': String(_ctx.videoOverviewDialog.anchorShotNo) === String(_ctx.shot.no) }]),
    "data-video-overview-shot-no": String(_ctx.shot.no),
    style: _normalizeStyle(_ctx.videoOverviewCardWindow.style(_ctx.shot, _ctx.position))
  }, [
    (_ctx.videoOverviewCardWindow.active(_ctx.shot, _ctx.position))
      ? (_openBlock(), _createElementBlock(_Fragment, { key: 0 }, [
          _createElementVNode("div", _hoisted_2, [
            (_ctx.shotVideoUrl(_ctx.shot.no))
              ? (_openBlock(), _createElementBlock("video", {
                  key: 0,
                  preload: "metadata",
                  src: _ctx.shotVideoUrl(_ctx.shot.no),
                  controls: "",
                  playsinline: "",
                  draggable: "true",
                  class: "native-video-drag",
                  title: "按住视频画面，可拖到微信、剪映或桌面",
                  "aria-label": '镜头 ' + _ctx.shot.no + ' 视频预览',
                  onDragstart: $event => (_ctx.startShotVideoDrag($event, _ctx.shot)),
                  onClick: _withModifiers(() => {}, ["stop"])
                }, null, 40 /* PROPS, NEED_HYDRATION */, _hoisted_3))
              : (_openBlock(), _createElementBlock("div", _hoisted_4, [
                  _createVNode(_component_el_icon, null, {
                    default: _withCtx(() => [
                      _createVNode(_component_VideoCamera)
                    ]),
                    _: 1 /* STABLE */
                  }),
                  _createElementVNode("span", null, _toDisplayString(_ctx.videoOverviewStatusLabel(_ctx.shot)), 1 /* TEXT */)
                ])),
            _createElementVNode("span", _hoisted_5, "#" + _toDisplayString(_ctx.shot.no), 1 /* TEXT */),
            _createElementVNode("span", {
              class: _normalizeClass(['video-overview-status', 'is-' + (['queued', 'generating', 'failed'].includes(_ctx.shotVideoStatus(_ctx.shot.no)) ? _ctx.shotVideoStatus(_ctx.shot.no) : (_ctx.shotVideoUrl(_ctx.shot.no) ? 'done' : 'idle'))])
            }, _toDisplayString(_ctx.videoOverviewStatusLabel(_ctx.shot)), 3 /* TEXT, CLASS */)
          ]),
          _createElementVNode("div", _hoisted_6, [
            _createElementVNode("div", {
              class: "video-overview-item-title",
              title: _ctx.shot.title || ('镜头 ' + _ctx.shot.no)
            }, [
              _createElementVNode("b", null, "镜头 " + _toDisplayString(_ctx.shot.no), 1 /* TEXT */),
              _createElementVNode("span", null, _toDisplayString(_ctx.shot.title || '未命名镜头'), 1 /* TEXT */)
            ], 8 /* PROPS */, _hoisted_7),
            _createElementVNode("div", _hoisted_8, [
              _createElementVNode("span", null, [
                _createVNode(_component_el_icon, null, {
                  default: _withCtx(() => [
                    _createVNode(_component_Clock)
                  ]),
                  _: 1 /* STABLE */
                }),
                _createTextVNode(_toDisplayString(_ctx.shotTimelineDuration(_ctx.shot)) + "s", 1 /* TEXT */)
              ])
            ]),
            _createElementVNode("div", _hoisted_9, [
              _createVNode(_component_el_button, {
                size: "small",
                text: "",
                "data-open-shot": _ctx.shot.item.id,
                onClick: $event => (_ctx.focusShotFromVideoOverview(_ctx.shot))
              }, {
                default: _withCtx(() => [
                  _createVNode(_component_el_icon, null, {
                    default: _withCtx(() => [
                      _createVNode(_component_Aim)
                    ]),
                    _: 1 /* STABLE */
                  }),
                  _cache[0] || (_cache[0] = _createElementVNode("span", null, "定位分镜", -1 /* CACHED */))
                ]),
                _: 1 /* STABLE */
              }, 8 /* PROPS */, ["data-open-shot", "onClick"]),
              _createVNode(_component_el_button, {
                size: "small",
                text: "",
                class: _normalizeClass(['video-overview-attention-button', { active: _ctx.isShotAttentionMarked(_ctx.shot) }]),
                title: _ctx.isShotAttentionMarked(_ctx.shot) ? '移出待处理' : '标注为待处理',
                "aria-label": _ctx.isShotAttentionMarked(_ctx.shot) ? '移出待处理' : '标注为待处理',
                disabled: _ctx.shotTimeline.busy,
                onClick: $event => (_ctx.toggleShotAttention(_ctx.shot))
              }, {
                default: _withCtx(() => [
                  _createVNode(_component_el_icon, null, {
                    default: _withCtx(() => [
                      _createVNode(_component_WarningFilled)
                    ]),
                    _: 1 /* STABLE */
                  }),
                  _createElementVNode("span", null, _toDisplayString(_ctx.isShotAttentionMarked(_ctx.shot) ? '移出待处理' : '标注待处理'), 1 /* TEXT */)
                ]),
                _: 1 /* STABLE */
              }, 8 /* PROPS */, ["class", "title", "aria-label", "disabled", "onClick"]),
              _createVNode(_component_el_button, {
                size: "small",
                type: "primary",
                plain: "",
                loading: _ctx.shotVideoStatus(_ctx.shot.no) === 'generating',
                disabled: ['queued', 'generating'].includes(_ctx.shotVideoStatus(_ctx.shot.no)),
                onClick: $event => (_ctx.generateShotVideo(_ctx.shot))
              }, {
                default: _withCtx(() => [
                  (_ctx.shotVideoUrl(_ctx.shot.no) || _ctx.shotVideoStatus(_ctx.shot.no) === 'failed')
                    ? (_openBlock(), _createBlock(_component_el_icon, { key: 0 }, {
                        default: _withCtx(() => [
                          _createVNode(_component_RefreshRight)
                        ]),
                        _: 1 /* STABLE */
                      }))
                    : (_openBlock(), _createBlock(_component_el_icon, { key: 1 }, {
                        default: _withCtx(() => [
                          _createVNode(_component_VideoPlay)
                        ]),
                        _: 1 /* STABLE */
                      })),
                  _createElementVNode("span", null, _toDisplayString(_ctx.videoOverviewActionLabel(_ctx.shot)), 1 /* TEXT */)
                ]),
                _: 1 /* STABLE */
              }, 8 /* PROPS */, ["loading", "disabled", "onClick"])
            ])
          ])
        ], 64 /* STABLE_FRAGMENT */))
      : _createCommentVNode("v-if", true)
  ], 14 /* CLASS, STYLE, PROPS */, _hoisted_1)), [
    [_directive_viewport_render, _ctx.videoOverviewCardWindow.binding(_ctx.shot, _ctx.position)]
  ])
}
})(window.Vue);
