window.ShotPanelRender={};
window.ShotPanelRender.manager=(function(Vue){const { createElementVNode: _createElementVNode, toDisplayString: _toDisplayString, createTextVNode: _createTextVNode, normalizeClass: _normalizeClass, resolveComponent: _resolveComponent, createVNode: _createVNode, withCtx: _withCtx, withKeys: _withKeys, renderList: _renderList, Fragment: _Fragment, openBlock: _openBlock, createElementBlock: _createElementBlock, createCommentVNode: _createCommentVNode, createBlock: _createBlock, withModifiers: _withModifiers, normalizeStyle: _normalizeStyle } = Vue

const _hoisted_1 = ["onKeydown"]
const _hoisted_2 = { class: "shot-timeline-head" }
const _hoisted_3 = { class: "shot-timeline-summary" }
const _hoisted_4 = { class: "shot-timeline-toolbar" }
const _hoisted_5 = {
  class: "shot-attention-filter",
  role: "group",
  "aria-label": "视频审核筛选"
}
const _hoisted_6 = ["aria-pressed", "onClick"]
const _hoisted_7 = ["aria-pressed", "onClick"]
const _hoisted_8 = ["aria-pressed", "onClick"]
const _hoisted_9 = { class: "shot-timeline-tool-group" }
const _hoisted_10 = { class: "shot-timeline-tool-group shot-jump-group" }
const _hoisted_11 = { class: "shot-timeline-tool-group shot-timeline-view-tools" }
const _hoisted_12 = {
  key: 0,
  class: "shot-attention-queue"
}
const _hoisted_13 = { class: "shot-attention-queue-head" }
const _hoisted_14 = ["onClick"]
const _hoisted_15 = ["onClick"]
const _hoisted_16 = { class: "shot-attention-queue-list" }
const _hoisted_17 = ["aria-current", "title", "onClick"]
const _hoisted_18 = {
  key: 1,
  class: "shot-timeline-selectbar"
}
const _hoisted_19 = { class: "shot-timeline-selectbar-label" }
const _hoisted_20 = { class: "shot-timeline-tool-group" }
const _hoisted_21 = { class: "shot-timeline-tool-group" }
const _hoisted_22 = { class: "shot-timeline-tool-group shot-timeline-transfer" }
const _hoisted_23 = ["onWheel"]
const _hoisted_24 = { class: "shot-timeline-lane" }
const _hoisted_25 = ["title"]
const _hoisted_26 = { class: "shot-timeline-scene-shots" }
const _hoisted_27 = ["draggable", "aria-selected", "onClick", "onDblclick", "onDragstart", "onDragover", "onDrop", "onDragend"]
const _hoisted_28 = { class: "shot-timeline-thumb" }
const _hoisted_29 = {
  key: 0,
  class: "shot-timeline-asset-preview"
}
const _hoisted_30 = ["title", "aria-label", "onClick", "onDblclick"]
const _hoisted_31 = ["src", "alt"]
const _hoisted_32 = ["title", "aria-label", "onClick", "onDblclick"]
const _hoisted_33 = ["aria-label", "aria-checked", "disabled", "onClick", "onDblclick"]
const _hoisted_34 = { class: "shot-timeline-item-body" }
const _hoisted_35 = { class: "shot-timeline-item-title" }
const _hoisted_36 = ["title"]
const _hoisted_37 = ["title", "aria-label", "disabled", "onClick"]
const _hoisted_38 = { class: "shot-timeline-item-meta" }
const _hoisted_39 = {
  key: 0,
  class: "shot-timeline-tracks"
}
const _hoisted_40 = ["title"]
const _hoisted_41 = ["title"]

return function render(_ctx, _cache) {
  const _component_VideoPause = _resolveComponent("VideoPause")
  const _component_el_icon = _resolveComponent("el-icon")
  const _component_WarningFilled = _resolveComponent("WarningFilled")
  const _component_el_button = _resolveComponent("el-button")
  const _component_Bottom = _resolveComponent("Bottom")
  const _component_Connection = _resolveComponent("Connection")
  const _component_el_input = _resolveComponent("el-input")
  const _component_Aim = _resolveComponent("Aim")
  const _component_el_segmented = _resolveComponent("el-segmented")
  const _component_el_switch = _resolveComponent("el-switch")
  const _component_el_slider = _resolveComponent("el-slider")
  const _component_ArrowLeft = _resolveComponent("ArrowLeft")
  const _component_ArrowRight = _resolveComponent("ArrowRight")
  const _component_Select = _resolveComponent("Select")
  const _component_el_option = _resolveComponent("el-option")
  const _component_el_select = _resolveComponent("el-select")
  const _component_Lock = _resolveComponent("Lock")
  const _component_Unlock = _resolveComponent("Unlock")
  const _component_CopyDocument = _resolveComponent("CopyDocument")
  const _component_Switch = _resolveComponent("Switch")
  const _component_Delete = _resolveComponent("Delete")
  const _component_Close = _resolveComponent("Close")
  const _component_Location = _resolveComponent("Location")
  const _component_VideoCamera = _resolveComponent("VideoCamera")
  const _component_VideoPlay = _resolveComponent("VideoPlay")
  const _component_Check = _resolveComponent("Check")
  const _component_Clock = _resolveComponent("Clock")
  const _component_el_tag = _resolveComponent("el-tag")

  return (_ctx.shotTimeline.visible && _ctx.currentShots.length)
    ? (_openBlock(), _createElementBlock("section", {
        key: 0,
        class: "shot-timeline-panel",
        tabindex: "0",
        onKeydown: _ctx.onShotTimelineKeydown
      }, [
        _createElementVNode("header", _hoisted_2, [
          _cache[3] || (_cache[3] = _createElementVNode("div", null, [
            _createElementVNode("div", { class: "eyebrow" }, "Visual Timeline"),
            _createElementVNode("h3", null, "可视化镜头时间线"),
            _createElementVNode("p", null, "勾选镜头可多选，Shift 连选；拖拽或 Alt+方向键调整顺序，L 锁定")
          ], -1 /* CACHED */)),
          _createElementVNode("div", _hoisted_3, [
            _createElementVNode("span", null, [
              _createElementVNode("b", null, _toDisplayString(_ctx.currentShots.length), 1 /* TEXT */),
              _cache[0] || (_cache[0] = _createTextVNode(" 镜头"))
            ]),
            _createElementVNode("span", null, [
              _createElementVNode("b", null, _toDisplayString(_ctx.shotTimelineTotalDuration), 1 /* TEXT */),
              _cache[1] || (_cache[1] = _createTextVNode(" 秒"))
            ]),
            _createElementVNode("span", null, [
              _createElementVNode("b", null, _toDisplayString(_ctx.shotTimelineSelectedCount), 1 /* TEXT */),
              _cache[2] || (_cache[2] = _createTextVNode(" 已选"))
            ])
          ])
        ]),
        _createElementVNode("div", _hoisted_4, [
          _createElementVNode("div", _hoisted_5, [
            _createElementVNode("button", {
              type: "button",
              class: _normalizeClass({ active: _ctx.shotTimeline.attentionFilter === 'all' }),
              "aria-pressed": _ctx.shotTimeline.attentionFilter === 'all',
              onClick: $event => (_ctx.setShotTimelineAttentionFilter('all'))
            }, "全部 " + _toDisplayString(_ctx.currentShots.length), 11 /* TEXT, CLASS, PROPS */, _hoisted_6),
            _createElementVNode("button", {
              type: "button",
              class: _normalizeClass({ active: _ctx.shotTimeline.attentionFilter === 'missing-video' }),
              "aria-pressed": _ctx.shotTimeline.attentionFilter === 'missing-video',
              onClick: $event => (_ctx.setShotTimelineAttentionFilter('missing-video'))
            }, [
              _createVNode(_component_el_icon, null, {
                default: _withCtx(() => [
                  _createVNode(_component_VideoPause)
                ]),
                _: 1 /* STABLE */
              }),
              _createElementVNode("span", null, "未生成 " + _toDisplayString(_ctx.shotTimelineMissingVideoCount), 1 /* TEXT */)
            ], 10 /* CLASS, PROPS */, _hoisted_7),
            _createElementVNode("button", {
              type: "button",
              class: _normalizeClass({ active: _ctx.shotTimeline.attentionFilter === 'attention' }),
              "aria-pressed": _ctx.shotTimeline.attentionFilter === 'attention',
              onClick: $event => (_ctx.setShotTimelineAttentionFilter('attention'))
            }, [
              _createVNode(_component_el_icon, null, {
                default: _withCtx(() => [
                  _createVNode(_component_WarningFilled)
                ]),
                _: 1 /* STABLE */
              }),
              _createElementVNode("span", null, "待处理 " + _toDisplayString(_ctx.shotTimelineAttentionCount), 1 /* TEXT */)
            ], 10 /* CLASS, PROPS */, _hoisted_8)
          ]),
          _createElementVNode("div", _hoisted_9, [
            _createVNode(_component_el_button, {
              size: "small",
              disabled: _ctx.shotTimeline.busy,
              onClick: _ctx.selectAllShotsInTimeline
            }, {
              default: _withCtx(() => _cache[4] || (_cache[4] = [
                _createTextVNode("全选")
              ])),
              _: 1 /* STABLE */,
              __: [4]
            }, 8 /* PROPS */, ["disabled", "onClick"]),
            _createVNode(_component_el_button, {
              size: "small",
              disabled: !_ctx.currentShots.length,
              onClick: $event => (_ctx.focusShotFromTimeline(_ctx.shotTimelineSelectedShots[0] || _ctx.currentShots[0]))
            }, {
              default: _withCtx(() => [
                _createVNode(_component_el_icon, null, {
                  default: _withCtx(() => [
                    _createVNode(_component_Bottom)
                  ]),
                  _: 1 /* STABLE */
                }),
                _cache[5] || (_cache[5] = _createElementVNode("span", null, "查看分镜卡片", -1 /* CACHED */))
              ]),
              _: 1 /* STABLE */,
              __: [5]
            }, 8 /* PROPS */, ["disabled", "onClick"]),
            _createVNode(_component_el_button, {
              size: "small",
              disabled: !_ctx.currentShots.length,
              onClick: _ctx.openBindingOverview,
              title: "选择素材并反查本集使用它的分镜"
            }, {
              default: _withCtx(() => [
                _createVNode(_component_el_icon, null, {
                  default: _withCtx(() => [
                    _createVNode(_component_Connection)
                  ]),
                  _: 1 /* STABLE */
                }),
                _cache[6] || (_cache[6] = _createElementVNode("span", null, "按素材查镜头", -1 /* CACHED */))
              ]),
              _: 1 /* STABLE */,
              __: [6]
            }, 8 /* PROPS */, ["disabled", "onClick"])
          ]),
          _createElementVNode("div", _hoisted_10, [
            _cache[8] || (_cache[8] = _createElementVNode("span", { class: "shot-timeline-tool-label" }, "跳到镜号", -1 /* CACHED */)),
            _createVNode(_component_el_input, {
              modelValue: _ctx.shotTimeline.jumpNo,
              "onUpdate:modelValue": $event => ((_ctx.shotTimeline.jumpNo) = $event),
              size: "small",
              class: "shot-jump-input",
              placeholder: "如 27",
              disabled: !_ctx.currentShots.length,
              "aria-label": "跳转到指定镜号",
              onKeyup: _withKeys(_ctx.jumpToShotNoInput, ["enter"])
            }, null, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue", "disabled", "onKeyup"]),
            _createVNode(_component_el_button, {
              size: "small",
              disabled: !_ctx.currentShots.length,
              onClick: _ctx.jumpToShotNoInput
            }, {
              default: _withCtx(() => [
                _createVNode(_component_el_icon, null, {
                  default: _withCtx(() => [
                    _createVNode(_component_Aim)
                  ]),
                  _: 1 /* STABLE */
                }),
                _cache[7] || (_cache[7] = _createElementVNode("span", null, "跳转", -1 /* CACHED */))
              ]),
              _: 1 /* STABLE */,
              __: [7]
            }, 8 /* PROPS */, ["disabled", "onClick"])
          ]),
          _createElementVNode("div", _hoisted_11, [
            _cache[9] || (_cache[9] = _createElementVNode("span", { class: "shot-timeline-tool-label" }, "卡片", -1 /* CACHED */)),
            _createVNode(_component_el_segmented, {
              size: "small",
              "model-value": _ctx.shotTimeline.cardDensity,
              options: _ctx.shotCardDensityOptions,
              disabled: _ctx.shotTimeline.busy,
              "aria-label": "分镜卡片密度",
              "onUpdate:modelValue": $event => (_ctx.setShotCardDensity($event))
            }, null, 8 /* PROPS */, ["model-value", "options", "disabled", "onUpdate:modelValue"]),
            _createVNode(_component_el_switch, {
              modelValue: _ctx.shotTimeline.groupByScene,
              "onUpdate:modelValue": $event => ((_ctx.shotTimeline.groupByScene) = $event),
              size: "small",
              disabled: _ctx.shotTimeline.busy,
              "active-text": "按场景分组"
            }, null, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue", "disabled"]),
            _cache[10] || (_cache[10] = _createElementVNode("span", { class: "shot-timeline-tool-label" }, "缩放", -1 /* CACHED */)),
            _createVNode(_component_el_slider, {
              modelValue: _ctx.shotTimeline.zoom,
              "onUpdate:modelValue": $event => ((_ctx.shotTimeline.zoom) = $event),
              disabled: _ctx.shotTimeline.busy,
              min: 0.65,
              max: 1.8,
              step: 0.05,
              "show-tooltip": false
            }, null, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue", "disabled"])
          ])
        ]),
        (_ctx.shotTimelineAttentionCount)
          ? (_openBlock(), _createElementBlock("div", _hoisted_12, [
              _createElementVNode("div", _hoisted_13, [
                _createElementVNode("span", null, [
                  _createVNode(_component_el_icon, null, {
                    default: _withCtx(() => [
                      _createVNode(_component_WarningFilled)
                    ]),
                    _: 1 /* STABLE */
                  }),
                  _cache[11] || (_cache[11] = _createElementVNode("strong", null, "待处理视频", -1 /* CACHED */)),
                  _createElementVNode("small", null, _toDisplayString(_ctx.shotTimelineAttentionCount) + " 条", 1 /* TEXT */)
                ]),
                _createElementVNode("div", null, [
                  _createElementVNode("button", {
                    type: "button",
                    title: "上一条待处理视频",
                    "aria-label": "上一条待处理视频",
                    onClick: _ctx.previousShotAttention
                  }, [
                    _createVNode(_component_el_icon, null, {
                      default: _withCtx(() => [
                        _createVNode(_component_ArrowLeft)
                      ]),
                      _: 1 /* STABLE */
                    })
                  ], 8 /* PROPS */, _hoisted_14),
                  _createElementVNode("button", {
                    type: "button",
                    title: "下一条待处理视频",
                    "aria-label": "下一条待处理视频",
                    onClick: _ctx.nextShotAttention
                  }, [
                    _createVNode(_component_el_icon, null, {
                      default: _withCtx(() => [
                        _createVNode(_component_ArrowRight)
                      ]),
                      _: 1 /* STABLE */
                    })
                  ], 8 /* PROPS */, _hoisted_15)
                ])
              ]),
              _createElementVNode("div", _hoisted_16, [
                (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.shotTimelineAttentionShots, (sh) => {
                  return (_openBlock(), _createElementBlock("button", {
                    key: 'attention:' + _ctx.sbEpisodeId + ':' + sh.no,
                    type: "button",
                    class: _normalizeClass({ active: String(_ctx.shotTimeline.activeAttentionNo) === String(sh.no) }),
                    "aria-current": String(_ctx.shotTimeline.activeAttentionNo) === String(sh.no) ? 'true' : null,
                    title: '跳转到镜头 ' + sh.no,
                    onClick: $event => (_ctx.focusShotAttention(sh))
                  }, [
                    _createElementVNode("b", null, "#" + _toDisplayString(sh.no), 1 /* TEXT */),
                    _createElementVNode("span", null, _toDisplayString(sh.title || ('镜头 ' + sh.no)), 1 /* TEXT */)
                  ], 10 /* CLASS, PROPS */, _hoisted_17))
                }), 128 /* KEYED_FRAGMENT */))
              ])
            ]))
          : _createCommentVNode("v-if", true),
        (_ctx.shotTimelineSelectedCount)
          ? (_openBlock(), _createElementBlock("div", _hoisted_18, [
              _createElementVNode("span", _hoisted_19, [
                _createVNode(_component_el_icon, null, {
                  default: _withCtx(() => [
                    _createVNode(_component_Select)
                  ]),
                  _: 1 /* STABLE */
                }),
                _createTextVNode("已选 " + _toDisplayString(_ctx.shotTimelineSelectedCount) + " 个镜头", 1 /* TEXT */)
              ]),
              _createElementVNode("div", _hoisted_20, [
                _createVNode(_component_el_button, {
                  size: "small",
                  disabled: _ctx.shotTimeline.busy,
                  onClick: $event => (_ctx.moveSelectedTimelineShots(-1))
                }, {
                  default: _withCtx(() => [
                    _createVNode(_component_el_icon, null, {
                      default: _withCtx(() => [
                        _createVNode(_component_ArrowLeft)
                      ]),
                      _: 1 /* STABLE */
                    }),
                    _cache[12] || (_cache[12] = _createElementVNode("span", null, "前移", -1 /* CACHED */))
                  ]),
                  _: 1 /* STABLE */,
                  __: [12]
                }, 8 /* PROPS */, ["disabled", "onClick"]),
                _createVNode(_component_el_button, {
                  size: "small",
                  disabled: _ctx.shotTimeline.busy,
                  onClick: $event => (_ctx.moveSelectedTimelineShots(1))
                }, {
                  default: _withCtx(() => [
                    _cache[13] || (_cache[13] = _createElementVNode("span", null, "后移", -1 /* CACHED */)),
                    _createVNode(_component_el_icon, null, {
                      default: _withCtx(() => [
                        _createVNode(_component_ArrowRight)
                      ]),
                      _: 1 /* STABLE */
                    })
                  ]),
                  _: 1 /* STABLE */,
                  __: [13]
                }, 8 /* PROPS */, ["disabled", "onClick"])
              ]),
              _createElementVNode("div", _hoisted_21, [
                _createVNode(_component_el_select, {
                  modelValue: _ctx.shotTimeline.reviewStatus,
                  "onUpdate:modelValue": $event => ((_ctx.shotTimeline.reviewStatus) = $event),
                  size: "small",
                  disabled: _ctx.shotTimeline.busy,
                  class: "shot-timeline-review-select",
                  placeholder: "审核状态"
                }, {
                  default: _withCtx(() => [
                    (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.shotTimelineReviewOptions, (item) => {
                      return (_openBlock(), _createBlock(_component_el_option, {
                        key: item.value,
                        label: item.label,
                        value: item.value
                      }, null, 8 /* PROPS */, ["label", "value"]))
                    }), 128 /* KEYED_FRAGMENT */))
                  ]),
                  _: 1 /* STABLE */
                }, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue", "disabled"]),
                _createVNode(_component_el_button, {
                  size: "small",
                  disabled: _ctx.shotTimeline.busy,
                  onClick: _ctx.applyShotTimelineReviewStatus
                }, {
                  default: _withCtx(() => [
                    _createVNode(_component_el_icon, null, {
                      default: _withCtx(() => [
                        _createVNode(_component_Select)
                      ]),
                      _: 1 /* STABLE */
                    }),
                    _cache[14] || (_cache[14] = _createElementVNode("span", null, "标记", -1 /* CACHED */))
                  ]),
                  _: 1 /* STABLE */,
                  __: [14]
                }, 8 /* PROPS */, ["disabled", "onClick"]),
                _createVNode(_component_el_button, {
                  size: "small",
                  disabled: _ctx.shotTimeline.busy,
                  title: "锁定镜头和当前选择的元素",
                  onClick: _ctx.lockSelectedTimelineShots
                }, {
                  default: _withCtx(() => [
                    _createVNode(_component_el_icon, null, {
                      default: _withCtx(() => [
                        _createVNode(_component_Lock)
                      ]),
                      _: 1 /* STABLE */
                    }),
                    _cache[15] || (_cache[15] = _createElementVNode("span", null, "锁定", -1 /* CACHED */))
                  ]),
                  _: 1 /* STABLE */,
                  __: [15]
                }, 8 /* PROPS */, ["disabled", "onClick"]),
                _createVNode(_component_el_button, {
                  size: "small",
                  disabled: _ctx.shotTimeline.busy,
                  onClick: _ctx.unlockSelectedTimelineShots
                }, {
                  default: _withCtx(() => [
                    _createVNode(_component_el_icon, null, {
                      default: _withCtx(() => [
                        _createVNode(_component_Unlock)
                      ]),
                      _: 1 /* STABLE */
                    }),
                    _cache[16] || (_cache[16] = _createElementVNode("span", null, "解锁", -1 /* CACHED */))
                  ]),
                  _: 1 /* STABLE */,
                  __: [16]
                }, 8 /* PROPS */, ["disabled", "onClick"])
              ]),
              _createElementVNode("div", _hoisted_22, [
                _createVNode(_component_el_select, {
                  modelValue: _ctx.shotTimeline.targetEpisodeId,
                  "onUpdate:modelValue": $event => ((_ctx.shotTimeline.targetEpisodeId) = $event),
                  size: "small",
                  disabled: _ctx.shotTimeline.busy,
                  clearable: "",
                  placeholder: "目标剧集"
                }, {
                  default: _withCtx(() => [
                    (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.shotTimelineTargetEpisodes, (episode) => {
                      return (_openBlock(), _createBlock(_component_el_option, {
                        key: episode.id,
                        label: '第 ' + episode.id + ' 集 · ' + episode.title,
                        value: episode.id
                      }, null, 8 /* PROPS */, ["label", "value"]))
                    }), 128 /* KEYED_FRAGMENT */))
                  ]),
                  _: 1 /* STABLE */
                }, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue", "disabled"]),
                _createVNode(_component_el_button, {
                  size: "small",
                  disabled: _ctx.shotTimeline.targetEpisodeId === '' || _ctx.shotTimeline.busy,
                  onClick: _ctx.copySelectedShotsToEpisode
                }, {
                  default: _withCtx(() => [
                    _createVNode(_component_el_icon, null, {
                      default: _withCtx(() => [
                        _createVNode(_component_CopyDocument)
                      ]),
                      _: 1 /* STABLE */
                    }),
                    _cache[17] || (_cache[17] = _createElementVNode("span", null, "复制到", -1 /* CACHED */))
                  ]),
                  _: 1 /* STABLE */,
                  __: [17]
                }, 8 /* PROPS */, ["disabled", "onClick"]),
                _createVNode(_component_el_button, {
                  size: "small",
                  type: "warning",
                  plain: "",
                  disabled: _ctx.shotTimeline.targetEpisodeId === '' || _ctx.shotTimeline.busy,
                  onClick: _ctx.moveSelectedShotsToEpisode
                }, {
                  default: _withCtx(() => [
                    _createVNode(_component_el_icon, null, {
                      default: _withCtx(() => [
                        _createVNode(_component_Switch)
                      ]),
                      _: 1 /* STABLE */
                    }),
                    _cache[18] || (_cache[18] = _createElementVNode("span", null, "移动到", -1 /* CACHED */))
                  ]),
                  _: 1 /* STABLE */,
                  __: [18]
                }, 8 /* PROPS */, ["disabled", "onClick"])
              ]),
              _createVNode(_component_el_button, {
                size: "small",
                type: "danger",
                plain: "",
                disabled: _ctx.shotTimeline.busy || _ctx.shotTimelineSelectedCount >= _ctx.currentShots.length,
                title: _ctx.shotTimelineSelectedCount >= _ctx.currentShots.length ? '本集至少保留一个分镜' : '删除当前选中的分镜',
                onClick: _ctx.deleteSelectedShots
              }, {
                default: _withCtx(() => [
                  _createVNode(_component_el_icon, null, {
                    default: _withCtx(() => [
                      _createVNode(_component_Delete)
                    ]),
                    _: 1 /* STABLE */
                  }),
                  _cache[19] || (_cache[19] = _createElementVNode("span", null, "删除所选分镜", -1 /* CACHED */))
                ]),
                _: 1 /* STABLE */,
                __: [19]
              }, 8 /* PROPS */, ["disabled", "title", "onClick"]),
              _createVNode(_component_el_button, {
                class: "shot-timeline-selectbar-clear",
                size: "small",
                text: "",
                disabled: _ctx.shotTimeline.busy,
                onClick: _ctx.clearShotTimelineSelection
              }, {
                default: _withCtx(() => [
                  _createVNode(_component_el_icon, null, {
                    default: _withCtx(() => [
                      _createVNode(_component_Close)
                    ]),
                    _: 1 /* STABLE */
                  }),
                  _cache[20] || (_cache[20] = _createElementVNode("span", null, "清除选择", -1 /* CACHED */))
                ]),
                _: 1 /* STABLE */,
                __: [20]
              }, 8 /* PROPS */, ["disabled", "onClick"])
            ]))
          : _createCommentVNode("v-if", true),
        _createElementVNode("div", {
          class: "shot-timeline-scroll",
          "aria-label": "镜头时间线",
          onWheel: _ctx.onShotTimelineWheel
        }, [
          _createElementVNode("div", _hoisted_24, [
            (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.shotTimelineGroups, (group) => {
              return (_openBlock(), _createElementBlock("section", {
                key: group.key,
                class: "shot-timeline-scene-group"
              }, [
                (_ctx.shotTimeline.groupByScene)
                  ? (_openBlock(), _createElementBlock("div", {
                      key: 0,
                      class: "shot-timeline-scene-label",
                      title: group.label
                    }, [
                      _createVNode(_component_el_icon, null, {
                        default: _withCtx(() => [
                          _createVNode(_component_Location)
                        ]),
                        _: 1 /* STABLE */
                      }),
                      _createElementVNode("span", null, _toDisplayString(group.label), 1 /* TEXT */),
                      _createElementVNode("b", null, _toDisplayString(group.shots.length), 1 /* TEXT */)
                    ], 8 /* PROPS */, _hoisted_25))
                  : _createCommentVNode("v-if", true),
                _createElementVNode("div", _hoisted_26, [
                  (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(group.shots, (sh) => {
                    return (_openBlock(), _createElementBlock("article", {
                      key: 'timeline:' + _ctx.sbEpisodeId + ':' + sh.no,
                      class: _normalizeClass(['shot-timeline-item', 'status-' + _ctx.shotTimelineVideoStatus(sh), {
                                selected: _ctx.isShotTimelineSelected(sh),
                                locked: _ctx.isShotLocked(sh),
                                'needs-attention': _ctx.isShotAttentionMarked(sh),
                                dragging: _ctx.shotTimeline.dragNo === String(sh.no),
                                'drop-before': _ctx.shotTimeline.dropNo === String(sh.no) && !_ctx.shotTimeline.dropAfter,
                                'drop-after': _ctx.shotTimeline.dropNo === String(sh.no) && _ctx.shotTimeline.dropAfter
                              }]),
                      style: _normalizeStyle(_ctx.shotTimelineStyle(sh)),
                      draggable: !_ctx.isShotLocked(sh),
                      "aria-selected": _ctx.isShotTimelineSelected(sh),
                      onClick: $event => (_ctx.selectShotInTimeline(sh, $event)),
                      onDblclick: $event => (_ctx.focusShotFromTimeline(sh)),
                      onDragstart: $event => (_ctx.startShotTimelineDrag(sh, $event)),
                      onDragover: _withModifiers($event => (_ctx.dragOverShotTimeline(sh, $event)), ["prevent"]),
                      onDrop: _withModifiers($event => (_ctx.dropShotTimeline(sh, $event)), ["prevent"]),
                      onDragend: _ctx.endShotTimelineDrag
                    }, [
                      _createElementVNode("div", _hoisted_28, [
                        (_ctx.shotTimelineElementPreview(sh).length)
                          ? (_openBlock(), _createElementBlock("div", _hoisted_29, [
                              (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.shotTimelineElementPreview(sh), (tag) => {
                                return (_openBlock(), _createElementBlock("button", {
                                  key: tag.cat + ':' + tag.name,
                                  type: "button",
                                  class: "shot-timeline-asset-thumb",
                                  title: '放大查看 ' + (tag.displayName || tag.name),
                                  "aria-label": '放大查看 ' + (tag.displayName || tag.name),
                                  onClick: _withModifiers($event => (_ctx.lightboxSrc = tag.labeledUrl || tag.url), ["stop"]),
                                  onDblclick: _withModifiers($event => (_ctx.lightboxSrc = tag.labeledUrl || tag.url), ["stop"])
                                }, [
                                  _createElementVNode("img", {
                                    src: tag.url,
                                    alt: tag.displayName || tag.name,
                                    loading: "lazy",
                                    decoding: "async"
                                  }, null, 8 /* PROPS */, _hoisted_31)
                                ], 40 /* PROPS, NEED_HYDRATION */, _hoisted_30))
                              }), 128 /* KEYED_FRAGMENT */))
                            ]))
                          : (_openBlock(), _createElementBlock("div", {
                              key: 1,
                              class: _normalizeClass(['shot-timeline-thumb-empty', { 'is-video-ready': _ctx.shotTimelineVideoUrl(sh) }])
                            }, [
                              _createVNode(_component_el_icon, null, {
                                default: _withCtx(() => [
                                  _createVNode(_component_VideoCamera)
                                ]),
                                _: 1 /* STABLE */
                              })
                            ], 2 /* CLASS */)),
                        (_ctx.shotTimelineVideoUrl(sh))
                          ? (_openBlock(), _createElementBlock("button", {
                              key: 2,
                              type: "button",
                              class: "shot-timeline-play",
                              title: '播放并放大镜头 ' + sh.no,
                              "aria-label": '播放并放大镜头 ' + sh.no,
                              onClick: _withModifiers($event => (_ctx.openShotTimelineVideo(sh, $event)), ["stop"]),
                              onDblclick: _withModifiers($event => (_ctx.openShotTimelineVideo(sh, $event)), ["stop"])
                            }, [
                              _createVNode(_component_el_icon, null, {
                                default: _withCtx(() => [
                                  _createVNode(_component_VideoPlay)
                                ]),
                                _: 1 /* STABLE */
                              }),
                              _cache[21] || (_cache[21] = _createElementVNode("span", null, "播放", -1 /* CACHED */))
                            ], 40 /* PROPS, NEED_HYDRATION */, _hoisted_32))
                          : _createCommentVNode("v-if", true),
                        _createElementVNode("button", {
                          type: "button",
                          class: "shot-timeline-select-mark",
                          role: "checkbox",
                          "aria-label": '选择镜头 ' + sh.no,
                          "aria-checked": _ctx.isShotTimelineSelected(sh),
                          disabled: _ctx.shotTimeline.busy,
                          onClick: _withModifiers($event => (_ctx.selectShotInTimeline(sh, { ctrlKey: true, shiftKey: $event.shiftKey })), ["stop"]),
                          onDblclick: _withModifiers(() => {}, ["stop"])
                        }, [
                          _createVNode(_component_el_icon, null, {
                            default: _withCtx(() => [
                              _createVNode(_component_Check)
                            ]),
                            _: 1 /* STABLE */
                          })
                        ], 40 /* PROPS, NEED_HYDRATION */, _hoisted_33),
                        _createElementVNode("span", {
                          class: _normalizeClass(['shot-timeline-status', 'is-' + _ctx.shotTimelineVideoStatus(sh)])
                        }, _toDisplayString(_ctx.shotTimelineVideoStatusLabel(sh)), 3 /* TEXT, CLASS */)
                      ]),
                      _createElementVNode("div", _hoisted_34, [
                        _createElementVNode("div", _hoisted_35, [
                          _createElementVNode("b", null, "#" + _toDisplayString(sh.no), 1 /* TEXT */),
                          _createElementVNode("span", {
                            title: sh.title
                          }, _toDisplayString(sh.title || ('镜头 ' + sh.no)), 9 /* TEXT, PROPS */, _hoisted_36),
                          _createElementVNode("button", {
                            type: "button",
                            class: _normalizeClass(['shot-timeline-attention-btn', { active: _ctx.isShotAttentionMarked(sh) }]),
                            title: _ctx.isShotAttentionMarked(sh) ? '移出待处理' : '标注为待处理',
                            "aria-label": _ctx.isShotAttentionMarked(sh) ? '移出待处理' : '标注为待处理',
                            disabled: _ctx.shotTimeline.busy,
                            onClick: _withModifiers($event => (_ctx.toggleShotAttention(sh)), ["stop"])
                          }, [
                            _createVNode(_component_el_icon, null, {
                              default: _withCtx(() => [
                                _createVNode(_component_WarningFilled)
                              ]),
                              _: 1 /* STABLE */
                            })
                          ], 10 /* CLASS, PROPS */, _hoisted_37),
                          (_ctx.isShotLocked(sh))
                            ? (_openBlock(), _createBlock(_component_el_icon, {
                                key: 0,
                                class: "shot-timeline-lock"
                              }, {
                                default: _withCtx(() => [
                                  _createVNode(_component_Lock)
                                ]),
                                _: 1 /* STABLE */
                              }))
                            : _createCommentVNode("v-if", true)
                        ]),
                        _createElementVNode("div", _hoisted_38, [
                          _createElementVNode("span", null, [
                            _createVNode(_component_el_icon, null, {
                              default: _withCtx(() => [
                                _createVNode(_component_Clock)
                              ]),
                              _: 1 /* STABLE */
                            }),
                            _createTextVNode(_toDisplayString(_ctx.shotTimelineDuration(sh)) + "s", 1 /* TEXT */)
                          ]),
                          _createVNode(_component_el_tag, {
                            size: "small",
                            effect: "plain",
                            type: _ctx.shotReviewType(sh)
                          }, {
                            default: _withCtx(() => [
                              _createTextVNode(_toDisplayString(_ctx.shotReviewLabel(sh)), 1 /* TEXT */)
                            ]),
                            _: 2 /* DYNAMIC */
                          }, 1032 /* PROPS, DYNAMIC_SLOTS */, ["type"])
                        ]),
                        (_ctx.shotTimelineElementPreview(sh).length || _ctx.shotTimelineAudioCount(sh))
                          ? (_openBlock(), _createElementBlock("div", _hoisted_39, [
                              (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.shotTimelineElementPreview(sh), (tag) => {
                                return (_openBlock(), _createElementBlock("span", {
                                  key: 'track:' + tag.cat + ':' + tag.name,
                                  class: _normalizeClass(["shot-timeline-track-dot", tag.cat]),
                                  title: tag.displayName || tag.name
                                }, null, 10 /* CLASS, PROPS */, _hoisted_40))
                              }), 128 /* KEYED_FRAGMENT */)),
                              (_ctx.shotTimelineAudioCount(sh))
                                ? (_openBlock(), _createElementBlock("span", {
                                    key: 0,
                                    class: "shot-timeline-audio-wave",
                                    title: _ctx.shotTimelineAudioCount(sh) + ' 个音频素材'
                                  }, _cache[22] || (_cache[22] = [
                                    _createElementVNode("i", null, null, -1 /* CACHED */),
                                    _createElementVNode("i", null, null, -1 /* CACHED */),
                                    _createElementVNode("i", null, null, -1 /* CACHED */),
                                    _createElementVNode("i", null, null, -1 /* CACHED */),
                                    _createElementVNode("i", null, null, -1 /* CACHED */)
                                  ]), 8 /* PROPS */, _hoisted_41))
                                : _createCommentVNode("v-if", true)
                            ]))
                          : _createCommentVNode("v-if", true)
                      ])
                    ], 46 /* CLASS, STYLE, PROPS, NEED_HYDRATION */, _hoisted_27))
                  }), 128 /* KEYED_FRAGMENT */))
                ])
              ]))
            }), 128 /* KEYED_FRAGMENT */))
          ])
        ], 40 /* PROPS, NEED_HYDRATION */, _hoisted_23)
      ], 40 /* PROPS, NEED_HYDRATION */, _hoisted_1))
    : _createCommentVNode("v-if", true)
}})(window.Vue);
window.ShotPanelRender.settings=(function(Vue){const { createElementVNode: _createElementVNode, renderList: _renderList, Fragment: _Fragment, openBlock: _openBlock, createElementBlock: _createElementBlock, resolveComponent: _resolveComponent, createBlock: _createBlock, withCtx: _withCtx, createVNode: _createVNode, createCommentVNode: _createCommentVNode, toDisplayString: _toDisplayString, normalizeClass: _normalizeClass } = Vue

const _hoisted_1 = {
  key: 0,
  class: "atelier-panel"
}
const _hoisted_2 = { class: "atelier-params" }
const _hoisted_3 = {
  key: 0,
  class: "atelier-param"
}
const _hoisted_4 = {
  key: 1,
  class: "atelier-param"
}
const _hoisted_5 = { class: "atelier-param" }
const _hoisted_6 = { class: "atelier-param storyboard-prefix-manager" }
const _hoisted_7 = { class: "storyboard-prefix-head" }
const _hoisted_8 = ["title"]
const _hoisted_9 = { key: 1 }
const _hoisted_10 = { class: "storyboard-prefix-actions" }
const _hoisted_11 = { class: "atelier-param" }
const _hoisted_12 = { class: "prompt-status-strip" }

return function render(_ctx, _cache) {
  const _component_el_option = _resolveComponent("el-option")
  const _component_el_select = _resolveComponent("el-select")
  const _component_el_switch = _resolveComponent("el-switch")
  const _component_el_input = _resolveComponent("el-input")
  const _component_Plus = _resolveComponent("Plus")
  const _component_el_icon = _resolveComponent("el-icon")
  const _component_el_button = _resolveComponent("el-button")
  const _component_Refresh = _resolveComponent("Refresh")
  const _component_Delete = _resolveComponent("Delete")
  const _component_EditPen = _resolveComponent("EditPen")
  const _component_VideoCamera = _resolveComponent("VideoCamera")

  return (_ctx.scriptUI.sbPanel === 'brief')
    ? (_openBlock(), _createElementBlock("div", _hoisted_1, [
        _createElementVNode("div", _hoisted_2, [
          (!_ctx.isCustomStoryboardPromptMode)
            ? (_openBlock(), _createElementBlock("label", _hoisted_3, [
                _cache[0] || (_cache[0] = _createElementVNode("span", null, "提示词套装", -1 /* CACHED */)),
                _createVNode(_component_el_select, {
                  modelValue: _ctx.storyboardPromptTemplateId,
                  "onUpdate:modelValue": $event => ((_ctx.storyboardPromptTemplateId) = $event),
                  size: "small",
                  style: {"width":"200px"}
                }, {
                  default: _withCtx(() => [
                    (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.storyboardPromptTemplates, (tpl) => {
                      return (_openBlock(), _createBlock(_component_el_option, {
                        key: tpl.id,
                        label: tpl.name,
                        value: tpl.id
                      }, null, 8 /* PROPS */, ["label", "value"]))
                    }), 128 /* KEYED_FRAGMENT */))
                  ]),
                  _: 1 /* STABLE */
                }, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue"])
              ]))
            : _createCommentVNode("v-if", true),
          (!_ctx.isCustomStoryboardPromptMode)
            ? (_openBlock(), _createElementBlock("label", _hoisted_4, [
                _cache[1] || (_cache[1] = _createElementVNode("span", null, "Q版视觉", -1 /* CACHED */)),
                _createVNode(_component_el_switch, {
                  modelValue: _ctx.scriptState.settings.useQVersion,
                  "onUpdate:modelValue": $event => ((_ctx.scriptState.settings.useQVersion) = $event),
                  size: "small",
                  "active-text": "开",
                  "inactive-text": "关",
                  onChange: _ctx.onScriptSettingChange
                }, null, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue", "onChange"])
              ]))
            : _createCommentVNode("v-if", true),
          _createElementVNode("label", _hoisted_5, [
            _cache[2] || (_cache[2] = _createElementVNode("span", null, "隐藏提示词", -1 /* CACHED */)),
            _createVNode(_component_el_switch, {
              modelValue: _ctx.scriptState.settings.hideStoryboardPrompts,
              "onUpdate:modelValue": $event => ((_ctx.scriptState.settings.hideStoryboardPrompts) = $event),
              size: "small",
              "active-text": "隐藏",
              "inactive-text": "显示",
              onChange: $event => {_ctx.clearShotPromptReveals(); _ctx.onScriptSettingChange()}
            }, null, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue", "onChange"])
          ]),
          _createElementVNode("div", _hoisted_6, [
            _createElementVNode("div", _hoisted_7, [
              _cache[3] || (_cache[3] = _createElementVNode("span", null, "视频提示词前缀", -1 /* CACHED */)),
              (_ctx.appliedShotHeaderPrefix)
                ? (_openBlock(), _createElementBlock("small", {
                    key: 0,
                    title: _ctx.appliedShotHeaderPrefix
                  }, "本集已应用 · " + _toDisplayString(_ctx.appliedShotHeaderPrefix.length) + " 字", 9 /* TEXT, PROPS */, _hoisted_8))
                : (_openBlock(), _createElementBlock("small", _hoisted_9, "本集未应用"))
            ]),
            _createVNode(_component_el_input, {
              modelValue: _ctx.shotHeaderPrefix,
              "onUpdate:modelValue": $event => ((_ctx.shotHeaderPrefix) = $event),
              type: "textarea",
              autosize: { minRows: 2, maxRows: 8 },
              resize: "vertical",
              maxlength: "4000",
              "show-word-limit": "",
              placeholder: "输入需要放在每个分镜开头的长提示词",
              onInput: _ctx.saveSettingsDebounced
            }, null, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue", "onInput"]),
            _createElementVNode("div", _hoisted_10, [
              _createVNode(_component_el_button, {
                size: "small",
                type: "primary",
                disabled: !String(_ctx.shotHeaderPrefix || '').trim(),
                onClick: _ctx.addShotHeaderPrefixToAll
              }, {
                default: _withCtx(() => [
                  _createVNode(_component_el_icon, null, {
                    default: _withCtx(() => [
                      _createVNode(_component_Plus)
                    ]),
                    _: 1 /* STABLE */
                  }),
                  _cache[4] || (_cache[4] = _createElementVNode("span", null, "添加到全部", -1 /* CACHED */))
                ]),
                _: 1 /* STABLE */,
                __: [4]
              }, 8 /* PROPS */, ["disabled", "onClick"]),
              _createVNode(_component_el_button, {
                size: "small",
                disabled: !_ctx.appliedShotHeaderPrefix || !String(_ctx.shotHeaderPrefix || '').trim(),
                onClick: _ctx.replaceShotHeaderPrefixForAll
              }, {
                default: _withCtx(() => [
                  _createVNode(_component_el_icon, null, {
                    default: _withCtx(() => [
                      _createVNode(_component_Refresh)
                    ]),
                    _: 1 /* STABLE */
                  }),
                  _cache[5] || (_cache[5] = _createElementVNode("span", null, "替换全部", -1 /* CACHED */))
                ]),
                _: 1 /* STABLE */,
                __: [5]
              }, 8 /* PROPS */, ["disabled", "onClick"]),
              _createVNode(_component_el_button, {
                size: "small",
                type: "danger",
                plain: "",
                disabled: !_ctx.appliedShotHeaderPrefix,
                onClick: _ctx.clearShotHeaderPrefix
              }, {
                default: _withCtx(() => [
                  _createVNode(_component_el_icon, null, {
                    default: _withCtx(() => [
                      _createVNode(_component_Delete)
                    ]),
                    _: 1 /* STABLE */
                  }),
                  _cache[6] || (_cache[6] = _createElementVNode("span", null, "删除全部", -1 /* CACHED */))
                ]),
                _: 1 /* STABLE */,
                __: [6]
              }, 8 /* PROPS */, ["disabled", "onClick"])
            ])
          ]),
          _createElementVNode("div", _hoisted_11, [
            _cache[7] || (_cache[7] = _createElementVNode("span", null, "当前提示词", -1 /* CACHED */)),
            _createElementVNode("div", _hoisted_12, [
              _createElementVNode("span", {
                class: _normalizeClass(['prompt-status-chip', { 'is-custom': _ctx.isCustomScriptPromptMode }])
              }, [
                _createVNode(_component_el_icon, null, {
                  default: _withCtx(() => [
                    _createVNode(_component_EditPen)
                  ]),
                  _: 1 /* STABLE */
                }),
                _createElementVNode("span", null, "剧本：" + _toDisplayString(_ctx.scriptPromptStatusText), 1 /* TEXT */)
              ], 2 /* CLASS */),
              _createElementVNode("span", {
                class: _normalizeClass(['prompt-status-chip', { 'is-custom': _ctx.isCustomStoryboardPromptMode }])
              }, [
                _createVNode(_component_el_icon, null, {
                  default: _withCtx(() => [
                    _createVNode(_component_VideoCamera)
                  ]),
                  _: 1 /* STABLE */
                }),
                _createElementVNode("span", null, "分镜：" + _toDisplayString(_ctx.storyboardPromptStatusText), 1 /* TEXT */)
              ], 2 /* CLASS */)
            ])
          ])
        ])
      ]))
    : _createCommentVNode("v-if", true)
}})(window.Vue);
window.ShotPanelRender.batch=(function(Vue){const { createElementVNode: _createElementVNode, resolveComponent: _resolveComponent, createVNode: _createVNode, createTextVNode: _createTextVNode, withCtx: _withCtx, toDisplayString: _toDisplayString, openBlock: _openBlock, createElementBlock: _createElementBlock, createCommentVNode: _createCommentVNode, createBlock: _createBlock, renderList: _renderList, Fragment: _Fragment } = Vue

const _hoisted_1 = { style: {"display":"flex","align-items":"center","gap":"8px"} }
const _hoisted_2 = { class: "batch-character-look-body" }
const _hoisted_3 = { class: "batch-character-look-scope" }
const _hoisted_4 = { class: "batch-character-look-form" }
const _hoisted_5 = { class: "batch-character-look-field has-preview" }
const _hoisted_6 = { class: "batch-character-look-selected-thumb" }
const _hoisted_7 = ["src"]
const _hoisted_8 = { class: "batch-character-look-option" }
const _hoisted_9 = { class: "batch-character-look-option-thumb" }
const _hoisted_10 = ["src"]
const _hoisted_11 = { class: "batch-character-look-option-copy" }
const _hoisted_12 = { class: "batch-character-look-field has-preview" }
const _hoisted_13 = { class: "batch-character-look-selected-thumb" }
const _hoisted_14 = ["src"]
const _hoisted_15 = { class: "batch-character-look-option visual" }
const _hoisted_16 = { class: "batch-character-look-option-thumb automatic" }
const _hoisted_17 = { class: "batch-character-look-option visual" }
const _hoisted_18 = { class: "batch-character-look-option-thumb" }
const _hoisted_19 = ["src"]
const _hoisted_20 = { class: "batch-character-look-option-copy" }
const _hoisted_21 = { class: "batch-character-look-field" }
const _hoisted_22 = { class: "batch-character-look-range" }
const _hoisted_23 = { class: "batch-character-look-summary" }
const _hoisted_24 = {
  key: 0,
  style: {"font-size":"12px","color":"var(--gold)","line-height":"1.6","margin":"-4px 0 12px"}
}
const _hoisted_25 = { style: {"display":"flex","align-items":"center","gap":"8px"} }
const _hoisted_26 = { style: {"display":"flex","align-items":"center","gap":"8px"} }

return function render(_ctx, _cache) {
  const _component_el_input_number = _resolveComponent("el-input-number")
  const _component_el_button = _resolveComponent("el-button")
  const _component_MagicStick = _resolveComponent("MagicStick")
  const _component_el_icon = _resolveComponent("el-icon")
  const _component_el_dialog = _resolveComponent("el-dialog")
  const _component_InfoFilled = _resolveComponent("InfoFilled")
  const _component_Avatar = _resolveComponent("Avatar")
  const _component_el_option = _resolveComponent("el-option")
  const _component_el_select = _resolveComponent("el-select")
  const _component_Refresh = _resolveComponent("Refresh")
  const _component_Picture = _resolveComponent("Picture")
  const _component_Aim = _resolveComponent("Aim")
  const _component_Check = _resolveComponent("Check")
  const _component_Film = _resolveComponent("Film")

  return (_openBlock(), _createElementBlock(_Fragment, null, [
    _createVNode(_component_el_dialog, {
      modelValue: _ctx.aiBindRangeDialog.visible,
      "onUpdate:modelValue": $event => ((_ctx.aiBindRangeDialog.visible) = $event),
      title: "范围AI绑定元素",
      width: "min(420px, 92vw)",
      "destroy-on-close": ""
    }, {
      footer: _withCtx(() => [
        _createVNode(_component_el_button, {
          onClick: $event => (_ctx.aiBindRangeDialog.visible = false)
        }, {
          default: _withCtx(() => _cache[3] || (_cache[3] = [
            _createTextVNode("取消")
          ])),
          _: 1 /* STABLE */,
          __: [3]
        }, 8 /* PROPS */, ["onClick"]),
        _createVNode(_component_el_button, {
          type: "primary",
          loading: _ctx.aiBinding.running && _ctx.aiBinding.scope === 'range',
          onClick: _ctx.confirmAiBindRange
        }, {
          default: _withCtx(() => [
            _createVNode(_component_el_icon, null, {
              default: _withCtx(() => [
                _createVNode(_component_MagicStick)
              ]),
              _: 1 /* STABLE */
            }),
            _cache[4] || (_cache[4] = _createElementVNode("span", null, "开始绑定", -1 /* CACHED */))
          ]),
          _: 1 /* STABLE */,
          __: [4]
        }, 8 /* PROPS */, ["loading", "onClick"])
      ]),
      default: _withCtx(() => [
        _cache[5] || (_cache[5] = _createElementVNode("div", { style: {"font-size":"13px","color":"var(--muted)","line-height":"1.7","margin-bottom":"12px"} }, " AI会重新判断指定镜号范围内的人物、场景、道具、特效绑定；当前关键词误匹配但AI不认可的元素会被排除，用户手动补的绑定会保留。 ", -1 /* CACHED */)),
        _createElementVNode("div", _hoisted_1, [
          _cache[0] || (_cache[0] = _createElementVNode("span", { style: {"min-width":"48px"} }, "从第", -1 /* CACHED */)),
          _createVNode(_component_el_input_number, {
            modelValue: _ctx.aiBindRangeDialog.fromNo,
            "onUpdate:modelValue": $event => ((_ctx.aiBindRangeDialog.fromNo) = $event),
            min: 1,
            "controls-position": "right",
            style: {"width":"120px"}
          }, null, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue"]),
          _cache[1] || (_cache[1] = _createElementVNode("span", null, "镜 到第", -1 /* CACHED */)),
          _createVNode(_component_el_input_number, {
            modelValue: _ctx.aiBindRangeDialog.toNo,
            "onUpdate:modelValue": $event => ((_ctx.aiBindRangeDialog.toNo) = $event),
            min: 1,
            "controls-position": "right",
            style: {"width":"120px"}
          }, null, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue"]),
          _cache[2] || (_cache[2] = _createElementVNode("span", null, "镜", -1 /* CACHED */))
        ])
      ]),
      _: 1 /* STABLE */,
      __: [5]
    }, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue"]),
    _createVNode(_component_el_dialog, {
      modelValue: _ctx.batchCharacterLookDialog.visible,
      "onUpdate:modelValue": $event => ((_ctx.batchCharacterLookDialog.visible) = $event),
      title: "批量人物造型",
      width: "680px",
      class: "batch-character-look-dialog",
      "destroy-on-close": "",
      "append-to-body": ""
    }, {
      footer: _withCtx(() => [
        _createVNode(_component_el_button, {
          onClick: $event => (_ctx.batchCharacterLookDialog.visible = false)
        }, {
          default: _withCtx(() => _cache[14] || (_cache[14] = [
            _createTextVNode("取消")
          ])),
          _: 1 /* STABLE */,
          __: [14]
        }, 8 /* PROPS */, ["onClick"]),
        _createVNode(_component_el_button, {
          type: "primary",
          disabled: !_ctx.batchCharacterLookAffectedCount,
          onClick: _ctx.confirmBatchCharacterLook
        }, {
          default: _withCtx(() => [
            _createVNode(_component_el_icon, null, {
              default: _withCtx(() => [
                _createVNode(_component_Check)
              ]),
              _: 1 /* STABLE */
            }),
            _createElementVNode("span", null, "应用到 " + _toDisplayString(_ctx.batchCharacterLookAffectedCount) + " 镜", 1 /* TEXT */)
          ]),
          _: 1 /* STABLE */
        }, 8 /* PROPS */, ["disabled", "onClick"])
      ]),
      default: _withCtx(() => [
        _createElementVNode("div", _hoisted_2, [
          _createElementVNode("div", _hoisted_3, [
            _createVNode(_component_el_icon, null, {
              default: _withCtx(() => [
                _createVNode(_component_InfoFilled)
              ]),
              _: 1 /* STABLE */
            }),
            _cache[6] || (_cache[6] = _createElementVNode("span", null, "仅应用于当前集", -1 /* CACHED */)),
            _createElementVNode("strong", null, _toDisplayString(_ctx.selectedSbEpisode?.title || ('第 ' + _ctx.sbEpisodeId + ' 集')), 1 /* TEXT */)
          ]),
          _createElementVNode("div", _hoisted_4, [
            _createElementVNode("label", _hoisted_5, [
              _cache[7] || (_cache[7] = _createElementVNode("span", null, "人物", -1 /* CACHED */)),
              _createElementVNode("span", _hoisted_6, [
                (_ctx.activeBatchCharacterLookGroup && _ctx.batchCharacterLookOwnerImageUrl(_ctx.activeBatchCharacterLookGroup))
                  ? (_openBlock(), _createElementBlock("img", {
                      key: 0,
                      src: _ctx.batchCharacterLookOwnerImageUrl(_ctx.activeBatchCharacterLookGroup),
                      alt: ""
                    }, null, 8 /* PROPS */, _hoisted_7))
                  : (_openBlock(), _createBlock(_component_el_icon, { key: 1 }, {
                      default: _withCtx(() => [
                        _createVNode(_component_Avatar)
                      ]),
                      _: 1 /* STABLE */
                    }))
              ]),
              _createVNode(_component_el_select, {
                modelValue: _ctx.batchCharacterLookDialog.ownerName,
                "onUpdate:modelValue": $event => ((_ctx.batchCharacterLookDialog.ownerName) = $event),
                "aria-label": "选择人物",
                placeholder: "选择人物",
                "popper-class": "batch-character-owner-select-popper",
                onChange: _ctx.changeBatchCharacterLookOwner
              }, {
                default: _withCtx(() => [
                  (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.batchCharacterLookGroups, (group) => {
                    return (_openBlock(), _createBlock(_component_el_option, {
                      key: group.name,
                      label: group.displayName,
                      value: group.name
                    }, {
                      default: _withCtx(() => [
                        _createElementVNode("div", _hoisted_8, [
                          _createElementVNode("span", _hoisted_9, [
                            (_ctx.batchCharacterLookOwnerImageUrl(group))
                              ? (_openBlock(), _createElementBlock("img", {
                                  key: 0,
                                  src: _ctx.batchCharacterLookOwnerImageUrl(group),
                                  alt: "",
                                  loading: "lazy",
                                  decoding: "async"
                                }, null, 8 /* PROPS */, _hoisted_10))
                              : (_openBlock(), _createBlock(_component_el_icon, { key: 1 }, {
                                  default: _withCtx(() => [
                                    _createVNode(_component_Avatar)
                                  ]),
                                  _: 1 /* STABLE */
                                }))
                          ]),
                          _createElementVNode("span", _hoisted_11, [
                            _createElementVNode("b", null, _toDisplayString(group.displayName), 1 /* TEXT */),
                            _createElementVNode("small", null, _toDisplayString(group.looks.length) + " 个造型", 1 /* TEXT */)
                          ])
                        ])
                      ]),
                      _: 2 /* DYNAMIC */
                    }, 1032 /* PROPS, DYNAMIC_SLOTS */, ["label", "value"]))
                  }), 128 /* KEYED_FRAGMENT */))
                ]),
                _: 1 /* STABLE */
              }, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue", "onChange"])
            ]),
            _createElementVNode("label", _hoisted_12, [
              _cache[9] || (_cache[9] = _createElementVNode("span", null, "造型", -1 /* CACHED */)),
              _createElementVNode("span", _hoisted_13, [
                (_ctx.activeBatchCharacterLook?.hasImage)
                  ? (_openBlock(), _createElementBlock("img", {
                      key: 0,
                      src: _ctx.characterLookImageUrl(_ctx.activeBatchCharacterLook),
                      alt: ""
                    }, null, 8 /* PROPS */, _hoisted_14))
                  : (_ctx.batchCharacterLookDialog.lookName === '__auto__')
                    ? (_openBlock(), _createBlock(_component_el_icon, { key: 1 }, {
                        default: _withCtx(() => [
                          _createVNode(_component_Refresh)
                        ]),
                        _: 1 /* STABLE */
                      }))
                    : (_openBlock(), _createBlock(_component_el_icon, { key: 2 }, {
                        default: _withCtx(() => [
                          _createVNode(_component_Picture)
                        ]),
                        _: 1 /* STABLE */
                      }))
              ]),
              _createVNode(_component_el_select, {
                modelValue: _ctx.batchCharacterLookDialog.lookName,
                "onUpdate:modelValue": $event => ((_ctx.batchCharacterLookDialog.lookName) = $event),
                "aria-label": "选择造型",
                placeholder: "选择造型",
                "popper-class": "batch-character-look-select-popper"
              }, {
                default: _withCtx(() => [
                  _createVNode(_component_el_option, {
                    label: "恢复自动匹配",
                    value: "__auto__"
                  }, {
                    default: _withCtx(() => [
                      _createElementVNode("div", _hoisted_15, [
                        _createElementVNode("span", _hoisted_16, [
                          _createVNode(_component_el_icon, null, {
                            default: _withCtx(() => [
                              _createVNode(_component_Refresh)
                            ]),
                            _: 1 /* STABLE */
                          })
                        ]),
                        _cache[8] || (_cache[8] = _createElementVNode("span", { class: "batch-character-look-option-copy" }, [
                          _createElementVNode("b", null, "恢复自动匹配"),
                          _createElementVNode("small", null, "移除这段范围的手动造型")
                        ], -1 /* CACHED */))
                      ])
                    ]),
                    _: 1 /* STABLE */
                  }),
                  (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.activeBatchCharacterLookGroup?.looks || [], (look) => {
                    return (_openBlock(), _createBlock(_component_el_option, {
                      key: look.name,
                      label: look.assetKind === 'main' ? '主形态' : (look.lookLabel || look.matchName || look.displayName),
                      value: look.name,
                      disabled: !look.hasImage
                    }, {
                      default: _withCtx(() => [
                        _createElementVNode("div", _hoisted_17, [
                          _createElementVNode("span", _hoisted_18, [
                            (look.hasImage)
                              ? (_openBlock(), _createElementBlock("img", {
                                  key: 0,
                                  src: _ctx.characterLookImageUrl(look),
                                  alt: "",
                                  loading: "lazy",
                                  decoding: "async"
                                }, null, 8 /* PROPS */, _hoisted_19))
                              : (_openBlock(), _createBlock(_component_el_icon, { key: 1 }, {
                                  default: _withCtx(() => [
                                    _createVNode(_component_Picture)
                                  ]),
                                  _: 1 /* STABLE */
                                }))
                          ]),
                          _createElementVNode("span", _hoisted_20, [
                            _createElementVNode("b", null, _toDisplayString(look.assetKind === 'main' ? '主形态' : (look.lookLabel || look.matchName || look.displayName)), 1 /* TEXT */),
                            _createElementVNode("small", null, _toDisplayString(look.hasImage ? (look.assetLabel || '人物') : '未出图'), 1 /* TEXT */)
                          ])
                        ])
                      ]),
                      _: 2 /* DYNAMIC */
                    }, 1032 /* PROPS, DYNAMIC_SLOTS */, ["label", "value", "disabled"]))
                  }), 128 /* KEYED_FRAGMENT */))
                ]),
                _: 1 /* STABLE */
              }, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue"])
            ]),
            _createElementVNode("div", _hoisted_21, [
              _cache[11] || (_cache[11] = _createElementVNode("span", null, "镜号范围", -1 /* CACHED */)),
              _createElementVNode("div", _hoisted_22, [
                _createVNode(_component_el_input_number, {
                  modelValue: _ctx.batchCharacterLookDialog.fromNo,
                  "onUpdate:modelValue": $event => ((_ctx.batchCharacterLookDialog.fromNo) = $event),
                  min: 1,
                  "controls-position": "right",
                  "aria-label": "起始镜号"
                }, null, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue"]),
                _cache[10] || (_cache[10] = _createElementVNode("span", null, "至", -1 /* CACHED */)),
                _createVNode(_component_el_input_number, {
                  modelValue: _ctx.batchCharacterLookDialog.toNo,
                  "onUpdate:modelValue": $event => ((_ctx.batchCharacterLookDialog.toNo) = $event),
                  min: 1,
                  "controls-position": "right",
                  "aria-label": "结束镜号"
                }, null, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue"])
              ])
            ])
          ]),
          _createElementVNode("div", _hoisted_23, [
            _createVNode(_component_el_icon, null, {
              default: _withCtx(() => [
                _createVNode(_component_Aim)
              ]),
              _: 1 /* STABLE */
            }),
            _createElementVNode("span", null, [
              _cache[12] || (_cache[12] = _createTextVNode("将影响当前集 ")),
              _createElementVNode("strong", null, _toDisplayString(_ctx.batchCharacterLookAffectedCount), 1 /* TEXT */),
              _cache[13] || (_cache[13] = _createTextVNode(" 个镜头；范围外及其他集保持不变。"))
            ])
          ])
        ])
      ]),
      _: 1 /* STABLE */
    }, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue"]),
    _createVNode(_component_el_dialog, {
      modelValue: _ctx.rangeSeqDialog.visible,
      "onUpdate:modelValue": $event => ((_ctx.rangeSeqDialog.visible) = $event),
      title: "范围首尾帧连续生成",
      width: "min(440px, 92vw)",
      "destroy-on-close": ""
    }, {
      footer: _withCtx(() => [
        _createVNode(_component_el_button, {
          onClick: $event => (_ctx.rangeSeqDialog.visible = false)
        }, {
          default: _withCtx(() => _cache[18] || (_cache[18] = [
            _createTextVNode("取消")
          ])),
          _: 1 /* STABLE */,
          __: [18]
        }, 8 /* PROPS */, ["onClick"]),
        _createVNode(_component_el_button, {
          type: "primary",
          onClick: _ctx.confirmRangeSequential
        }, {
          default: _withCtx(() => [
            _createVNode(_component_el_icon, null, {
              default: _withCtx(() => [
                _createVNode(_component_Film)
              ]),
              _: 1 /* STABLE */
            }),
            _createElementVNode("span", null, _toDisplayString(_ctx.sequentialRunning ? '加入队列' : '开始生成'), 1 /* TEXT */)
          ]),
          _: 1 /* STABLE */
        }, 8 /* PROPS */, ["onClick"])
      ]),
      default: _withCtx(() => [
        _cache[19] || (_cache[19] = _createElementVNode("div", { style: {"font-size":"13px","color":"var(--muted)","line-height":"1.7","margin-bottom":"12px"} }, " 按镜号依次出片，每镜完成后自动取尾帧作为下一镜的开场帧。区间前一镜若已出片，首镜也会自动衔接；范围内已有视频的镜头会跳过。 ", -1 /* CACHED */)),
        (_ctx.sequentialRunning)
          ? (_openBlock(), _createElementBlock("div", _hoisted_24, " 当前首尾帧任务会继续运行，新范围将加入等待队列，前一段完成后自动开始。 "))
          : _createCommentVNode("v-if", true),
        _createElementVNode("div", _hoisted_25, [
          _cache[15] || (_cache[15] = _createElementVNode("span", { style: {"min-width":"48px"} }, "从第", -1 /* CACHED */)),
          _createVNode(_component_el_input_number, {
            modelValue: _ctx.rangeSeqDialog.fromNo,
            "onUpdate:modelValue": $event => ((_ctx.rangeSeqDialog.fromNo) = $event),
            min: 1,
            "controls-position": "right",
            style: {"width":"120px"}
          }, null, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue"]),
          _cache[16] || (_cache[16] = _createElementVNode("span", null, "镜 到第", -1 /* CACHED */)),
          _createVNode(_component_el_input_number, {
            modelValue: _ctx.rangeSeqDialog.toNo,
            "onUpdate:modelValue": $event => ((_ctx.rangeSeqDialog.toNo) = $event),
            min: 1,
            "controls-position": "right",
            style: {"width":"120px"}
          }, null, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue"]),
          _cache[17] || (_cache[17] = _createElementVNode("span", null, "镜", -1 /* CACHED */))
        ])
      ]),
      _: 1 /* STABLE */,
      __: [19]
    }, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue"]),
    _createVNode(_component_el_dialog, {
      modelValue: _ctx.videoRangeDialog.visible,
      "onUpdate:modelValue": $event => ((_ctx.videoRangeDialog.visible) = $event),
      title: "自定义范围生成视频",
      width: "min(440px, 92vw)",
      "destroy-on-close": ""
    }, {
      footer: _withCtx(() => [
        _createVNode(_component_el_button, {
          onClick: $event => (_ctx.videoRangeDialog.visible = false)
        }, {
          default: _withCtx(() => _cache[23] || (_cache[23] = [
            _createTextVNode("取消")
          ])),
          _: 1 /* STABLE */,
          __: [23]
        }, 8 /* PROPS */, ["onClick"]),
        _createVNode(_component_el_button, {
          type: "primary",
          disabled: _ctx.batchVideoRunning || _ctx.sequentialRunning,
          onClick: _ctx.confirmVideoRange
        }, {
          default: _withCtx(() => [
            _createVNode(_component_el_icon, null, {
              default: _withCtx(() => [
                _createVNode(_component_Film)
              ]),
              _: 1 /* STABLE */
            }),
            _cache[24] || (_cache[24] = _createElementVNode("span", null, "开始生成", -1 /* CACHED */))
          ]),
          _: 1 /* STABLE */,
          __: [24]
        }, 8 /* PROPS */, ["disabled", "onClick"])
      ]),
      default: _withCtx(() => [
        _cache[25] || (_cache[25] = _createElementVNode("div", { style: {"font-size":"13px","color":"var(--muted)","line-height":"1.7","margin-bottom":"12px"} }, " 只提交指定镜号范围内的视频任务；已经生成或正在生成的镜头会自动跳过，不会重复扣费。 ", -1 /* CACHED */)),
        _createElementVNode("div", _hoisted_26, [
          _cache[20] || (_cache[20] = _createElementVNode("span", { style: {"min-width":"48px"} }, "从第", -1 /* CACHED */)),
          _createVNode(_component_el_input_number, {
            modelValue: _ctx.videoRangeDialog.fromNo,
            "onUpdate:modelValue": $event => ((_ctx.videoRangeDialog.fromNo) = $event),
            min: 1,
            step: 1,
            "step-strictly": "",
            "controls-position": "right",
            style: {"width":"120px"},
            "aria-label": "起始镜号"
          }, null, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue"]),
          _cache[21] || (_cache[21] = _createElementVNode("span", null, "镜 到第", -1 /* CACHED */)),
          _createVNode(_component_el_input_number, {
            modelValue: _ctx.videoRangeDialog.toNo,
            "onUpdate:modelValue": $event => ((_ctx.videoRangeDialog.toNo) = $event),
            min: 1,
            step: 1,
            "step-strictly": "",
            "controls-position": "right",
            style: {"width":"120px"},
            "aria-label": "结束镜号"
          }, null, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue"]),
          _cache[22] || (_cache[22] = _createElementVNode("span", null, "镜", -1 /* CACHED */))
        ])
      ]),
      _: 1 /* STABLE */,
      __: [25]
    }, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue"])
  ], 64 /* STABLE_FRAGMENT */))
}})(window.Vue);
window.ShotPanelRender.video=(function(Vue){const { createElementVNode: _createElementVNode, resolveComponent: _resolveComponent, createVNode: _createVNode, renderList: _renderList, Fragment: _Fragment, openBlock: _openBlock, createElementBlock: _createElementBlock, createBlock: _createBlock, withCtx: _withCtx, createCommentVNode: _createCommentVNode, withModifiers: _withModifiers, normalizeClass: _normalizeClass, normalizeStyle: _normalizeStyle, toDisplayString: _toDisplayString, createTextVNode: _createTextVNode } = Vue

const _hoisted_1 = ["onClick"]
const _hoisted_2 = { class: "shot-video-setting" }
const _hoisted_3 = {
  key: 0,
  class: "shot-video-setting"
}
const _hoisted_4 = {
  key: 1,
  class: "shot-video-setting"
}
const _hoisted_5 = {
  key: 2,
  class: "shot-video-setting"
}
const _hoisted_6 = { class: "video-canvas" }
const _hoisted_7 = ["src", "alt"]
const _hoisted_8 = ["src", "onDragstart", "onLoadeddata", "onError"]
const _hoisted_9 = {
  class: "video-lazy-status",
  "aria-hidden": "true"
}
const _hoisted_10 = {
  key: 1,
  class: "video-ph"
}
const _hoisted_11 = { class: "shot-video-progress-wrap" }
const _hoisted_12 = { class: "shot-video-progress-text" }
const _hoisted_13 = {
  key: 2,
  class: "video-ph is-reconciling"
}
const _hoisted_14 = { key: 0 }
const _hoisted_15 = {
  key: 3,
  class: "video-ph"
}
const _hoisted_16 = { class: "shot-video-progress-wrap" }
const _hoisted_17 = { class: "shot-video-progress-text" }
const _hoisted_18 = { key: 0 }
const _hoisted_19 = { key: 1 }
const _hoisted_20 = {
  key: 4,
  class: "video-ph"
}
const _hoisted_21 = {
  key: 5,
  class: "video-ph is-failed"
}
const _hoisted_22 = ["title"]
const _hoisted_23 = { key: 0 }
const _hoisted_24 = {
  key: 6,
  class: "video-ph"
}
const _hoisted_25 = { class: "video-actions" }
const _hoisted_26 = ["onChange"]

return function render(_ctx, _cache) {
  const _component_el_option = _resolveComponent("el-option")
  const _component_el_select = _resolveComponent("el-select")
  const _component_RefreshLeft = _resolveComponent("RefreshLeft")
  const _component_el_icon = _resolveComponent("el-icon")
  const _component_el_button = _resolveComponent("el-button")
  const _component_Loading = _resolveComponent("Loading")
  const _component_el_progress = _resolveComponent("el-progress")
  const _component_WarningFilled = _resolveComponent("WarningFilled")
  const _component_Wallet = _resolveComponent("Wallet")
  const _component_VideoPlay = _resolveComponent("VideoPlay")
  const _component_UploadFilled = _resolveComponent("UploadFilled")
  const _component_Camera = _resolveComponent("Camera")
  const _component_Histogram = _resolveComponent("Histogram")
  const _component_Refresh = _resolveComponent("Refresh")
  const _component_Close = _resolveComponent("Close")
  const _component_Film = _resolveComponent("Film")
  const _component_VideoCamera = _resolveComponent("VideoCamera")

  return (_openBlock(), _createElementBlock(_Fragment, null, [
    _createElementVNode("div", {
      class: _normalizeClass(['shot-video-settings', { 'has-account-and-model': _ctx.effectiveShotVideoProvider(_ctx.shot) === 'neowow' || (_ctx.effectiveShotVideoProvider(_ctx.shot) === 'video-api' && _ctx.pluginChannelId(_ctx.shotPluginModel(_ctx.shot))) }]),
      onClick: _withModifiers(() => {}, ["stop"])
    }, [
      _createElementVNode("label", _hoisted_2, [
        _cache[0] || (_cache[0] = _createElementVNode("span", null, "渠道", -1 /* CACHED */)),
        _createVNode(_component_el_select, {
          "model-value": _ctx.shotVideoEngineValue(_ctx.shot) || undefined,
          persistent: false,
          placeholder: "请选择",
          size: "small",
          title: _ctx.shotVideoSettingsSummary(_ctx.shot),
          onChange: $event => (_ctx.selectShotVideoEngine(_ctx.shot, $event))
        }, {
          default: _withCtx(() => [
            _createVNode(_component_el_option, {
              label: '跟随本集（' + _ctx.currentVideoProviderLabel + '）',
              value: ""
            }, null, 8 /* PROPS */, ["label"]),
            (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.pluginVideoProviderOptions, (item) => {
              return (_openBlock(), _createBlock(_component_el_option, {
                key: item.value,
                label: item.label,
                value: item.value
              }, null, 8 /* PROPS */, ["label", "value"]))
            }), 128 /* KEYED_FRAGMENT */))
          ]),
          _: 1 /* STABLE */
        }, 8 /* PROPS */, ["model-value", "title", "onChange"])
      ]),
      (['dreamina-agent', 'neowow'].includes(_ctx.effectiveShotVideoProvider(_ctx.shot)))
        ? (_openBlock(), _createElementBlock("label", _hoisted_3, [
            _cache[1] || (_cache[1] = _createElementVNode("span", null, "账号", -1 /* CACHED */)),
            _createVNode(_component_el_select, {
              "model-value": _ctx.shotVideoAccountId(_ctx.shot),
              persistent: false,
              size: "small",
              title: _ctx.shotVideoSettingsSummary(_ctx.shot),
              onChange: $event => (_ctx.setShotVideoAccountId(_ctx.shot, $event))
            }, {
              default: _withCtx(() => [
                (_ctx.effectiveShotVideoProvider(_ctx.shot) === 'dreamina-agent')
                  ? (_openBlock(), _createElementBlock(_Fragment, { key: 0 }, [
                      _createVNode(_component_el_option, {
                        label: "跟随本集账号",
                        value: ""
                      }),
                      (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.cfg.video.dreaminaAgentAccounts, (account) => {
                        return (_openBlock(), _createBlock(_component_el_option, {
                          key: account.id,
                          label: account.name || account.id,
                          value: account.id
                        }, null, 8 /* PROPS */, ["label", "value"]))
                      }), 128 /* KEYED_FRAGMENT */))
                    ], 64 /* STABLE_FRAGMENT */))
                  : (_openBlock(), _createElementBlock(_Fragment, { key: 1 }, [
                      _createVNode(_component_el_option, {
                        label: '跟随本集（' + _ctx.neowowEpisodeAccountLabel() + '）',
                        value: ""
                      }, null, 8 /* PROPS */, ["label"]),
                      (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.cfg.video.neowowAccounts, (account) => {
                        return (_openBlock(), _createBlock(_component_el_option, {
                          key: account.id,
                          label: _ctx.neowowAccountOptionLabel(account),
                          value: account.id,
                          disabled: !account.hasCliApiKey || account.enabled === false || ['expired', 'logged_out', 'invalid', 'logging_in'].includes(account.status) || (account.points != null && Number(account.points) <= 0)
                        }, null, 8 /* PROPS */, ["label", "value", "disabled"]))
                      }), 128 /* KEYED_FRAGMENT */))
                    ], 64 /* STABLE_FRAGMENT */))
              ]),
              _: 1 /* STABLE */
            }, 8 /* PROPS */, ["model-value", "title", "onChange"])
          ]))
        : _createCommentVNode("v-if", true),
      (_ctx.effectiveShotVideoProvider(_ctx.shot) === 'video-api' && _ctx.pluginChannelId(_ctx.shotPluginModel(_ctx.shot)))
        ? (_openBlock(), _createElementBlock("label", _hoisted_4, [
            _cache[2] || (_cache[2] = _createElementVNode("span", null, "插件渠道", -1 /* CACHED */)),
            _createVNode(_component_el_select, {
              "model-value": _ctx.pluginChannelId(_ctx.shotPluginModel(_ctx.shot)),
              persistent: false,
              size: "small",
              placeholder: "先选择插件渠道",
              onChange: $event => (_ctx.selectShotPluginChannel(_ctx.shot,$event))
            }, {
              default: _withCtx(() => [
                (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.videoPluginChannels, (item) => {
                  return (_openBlock(), _createBlock(_component_el_option, {
                    key: item.value,
                    label: item.label,
                    value: item.value
                  }, null, 8 /* PROPS */, ["label", "value"]))
                }), 128 /* KEYED_FRAGMENT */))
              ]),
              _: 1 /* STABLE */
            }, 8 /* PROPS */, ["model-value", "onChange"])
          ]))
        : _createCommentVNode("v-if", true),
      (_ctx.effectiveShotVideoProvider(_ctx.shot) !== 'dreamina-agent')
        ? (_openBlock(), _createElementBlock("label", _hoisted_5, [
            _cache[3] || (_cache[3] = _createElementVNode("span", null, "模型", -1 /* CACHED */)),
            _createVNode(_component_el_select, {
              "model-value": _ctx.shotVideoModel(_ctx.shot) || undefined,
              persistent: false,
              placeholder: "请选择",
              size: "small",
              filterable: "",
              "allow-create": _ctx.shotVideoAllowCreateModel(_ctx.shot) && !(_ctx.effectiveShotVideoProvider(_ctx.shot) === 'video-api' && _ctx.pluginChannelId(_ctx.shotPluginModel(_ctx.shot))),
              "default-first-option": "",
              title: _ctx.shotVideoSettingsSummary(_ctx.shot),
              onChange: $event => (_ctx.setShotVideoModel(_ctx.shot, $event))
            }, {
              default: _withCtx(() => [
                (_ctx.effectiveShotVideoProvider(_ctx.shot) !== 'video-api' || _ctx.pluginChannelId(_ctx.shotPluginModel(_ctx.shot)) === _ctx.pluginChannelId(_ctx.videoBar.apiModel))
                  ? (_openBlock(), _createBlock(_component_el_option, {
                      key: 0,
                      label: _ctx.shotVideoDefaultModelLabel(_ctx.shot),
                      value: ""
                    }, null, 8 /* PROPS */, ["label"]))
                  : _createCommentVNode("v-if", true),
                (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.effectiveShotVideoProvider(_ctx.shot) === 'video-api' ? _ctx.scopedPluginModelOptions(_ctx.shotVideoModelOptions(_ctx.shot),_ctx.shotPluginModel(_ctx.shot)) : _ctx.shotVideoModelOptions(_ctx.shot), (m) => {
                  return (_openBlock(), _createBlock(_component_el_option, {
                    key: m.value,
                    label: m.label,
                    value: m.value,
                    disabled: m.disabled
                  }, null, 8 /* PROPS */, ["label", "value", "disabled"]))
                }), 128 /* KEYED_FRAGMENT */))
              ]),
              _: 1 /* STABLE */
            }, 8 /* PROPS */, ["model-value", "allow-create", "title", "onChange"])
          ]))
        : _createCommentVNode("v-if", true),
      (_ctx.hasShotVideoSettings(_ctx.shot))
        ? (_openBlock(), _createBlock(_component_el_button, {
            key: 3,
            size: "small",
            text: "",
            type: "info",
            title: "恢复跟随本集视频设置",
            onClick: $event => (_ctx.resetShotVideoSettings(_ctx.shot))
          }, {
            default: _withCtx(() => [
              _createVNode(_component_el_icon, null, {
                default: _withCtx(() => [
                  _createVNode(_component_RefreshLeft)
                ]),
                _: 1 /* STABLE */
              })
            ]),
            _: 1 /* STABLE */
          }, 8 /* PROPS */, ["onClick"]))
        : _createCommentVNode("v-if", true)
    ], 10 /* CLASS, PROPS */, _hoisted_1),
    _createElementVNode("div", _hoisted_6, [
      (_ctx.shotVideoUrl(_ctx.shot.no))
        ? (_openBlock(), _createElementBlock(_Fragment, { key: 0 }, [
            (_ctx.shotTimelineElementPreview(_ctx.shot)[0])
              ? (_openBlock(), _createElementBlock("img", {
                  key: 0,
                  class: "video-lazy-poster",
                  src: _ctx.shotTimelineElementPreview(_ctx.shot)[0].url,
                  alt: _ctx.shotTimelineElementPreview(_ctx.shot)[0].displayName || _ctx.shotTimelineElementPreview(_ctx.shot)[0].name,
                  loading: "lazy",
                  decoding: "async"
                }, null, 8 /* PROPS */, _hoisted_7))
              : _createCommentVNode("v-if", true),
            _createElementVNode("video", {
              src: _ctx.shotVideoUrl(_ctx.shot.no),
              class: "lazy-shot-video native-video-drag",
              controls: "",
              playsinline: "",
              preload: "metadata",
              draggable: "true",
              title: "按住视频画面，可拖到微信、剪映或桌面",
              onDragstart: $event => (_ctx.startShotVideoDrag($event, _ctx.shot)),
              onLoadeddata: $event => (_ctx.markShotVideoLoaded(_ctx.shot.no)),
              onError: $event => (_ctx.markShotVideoLoadFailed(_ctx.shot.no))
            }, null, 40 /* PROPS, NEED_HYDRATION */, _hoisted_8),
            _createElementVNode("div", _hoisted_9, [
              _createVNode(_component_el_icon, null, {
                default: _withCtx(() => [
                  _createVNode(_component_Loading)
                ]),
                _: 1 /* STABLE */
              }),
              _cache[4] || (_cache[4] = _createElementVNode("span", { class: "video-lazy-status-loading" }, "正在载入视频", -1 /* CACHED */)),
              _cache[5] || (_cache[5] = _createElementVNode("span", { class: "video-lazy-status-error" }, "视频加载失败", -1 /* CACHED */))
            ])
          ], 64 /* STABLE_FRAGMENT */))
        : (_ctx.shotVideoStatus(_ctx.shot.no) === 'generating')
          ? (_openBlock(), _createElementBlock("div", _hoisted_10, [
              _createVNode(_component_el_icon, { class: "is-loading" }, {
                default: _withCtx(() => [
                  _createVNode(_component_Loading)
                ]),
                _: 1 /* STABLE */
              }),
              _cache[6] || (_cache[6] = _createElementVNode("span", null, "生成中", -1 /* CACHED */)),
              _createElementVNode("div", _hoisted_11, [
                _createVNode(_component_el_progress, {
                  class: "shot-video-progress theme-running-progress",
                  style: _normalizeStyle({ '--runner-progress': _ctx.shotVideoProgress(_ctx.shot) + '%' }),
                  percentage: _ctx.shotVideoProgress(_ctx.shot),
                  "show-text": false
                }, null, 8 /* PROPS */, ["style", "percentage"]),
                _createElementVNode("small", _hoisted_12, _toDisplayString(_ctx.shotVideoProgressText(_ctx.shot)), 1 /* TEXT */)
              ]),
              _createElementVNode("small", null, "已分配到" + _toDisplayString(_ctx.shotVideoSettingsSummary(_ctx.shot)) + "，生成完成后自动拉回", 1 /* TEXT */)
            ]))
          : (_ctx.shotVideoStatus(_ctx.shot.no) === 'queued' && _ctx.shotVideoNeedsReconciliation(_ctx.shot))
            ? (_openBlock(), _createElementBlock("div", _hoisted_13, [
                _createVNode(_component_el_icon, null, {
                  default: _withCtx(() => [
                    _createVNode(_component_WarningFilled)
                  ]),
                  _: 1 /* STABLE */
                }),
                _createElementVNode("span", null, _toDisplayString(_ctx.shotVideoReconciliationTitle(_ctx.shot)), 1 /* TEXT */),
                _createElementVNode("small", null, _toDisplayString(_ctx.shotVideoProgressText(_ctx.shot)), 1 /* TEXT */),
                (_ctx.shotVideoPointsText(_ctx.shot))
                  ? (_openBlock(), _createElementBlock("small", _hoisted_14, _toDisplayString(_ctx.shotVideoPointsText(_ctx.shot)), 1 /* TEXT */))
                  : _createCommentVNode("v-if", true),
                _createElementVNode("small", null, _toDisplayString(_ctx.shotVideoReconciliationHint(_ctx.shot)), 1 /* TEXT */)
              ]))
            : (_ctx.shotVideoStatus(_ctx.shot.no) === 'queued')
              ? (_openBlock(), _createElementBlock("div", _hoisted_15, [
                  _createVNode(_component_el_icon, { class: "is-loading" }, {
                    default: _withCtx(() => [
                      _createVNode(_component_Loading)
                    ]),
                    _: 1 /* STABLE */
                  }),
                  _createElementVNode("span", null, _toDisplayString(_ctx.shotVideoPendingLabel(_ctx.shot)), 1 /* TEXT */),
                  _createElementVNode("div", _hoisted_16, [
                    _createVNode(_component_el_progress, {
                      class: "shot-video-progress theme-running-progress",
                      style: _normalizeStyle({ '--runner-progress': _ctx.shotVideoProgress(_ctx.shot) + '%' }),
                      percentage: _ctx.shotVideoProgress(_ctx.shot),
                      "show-text": false
                    }, null, 8 /* PROPS */, ["style", "percentage"]),
                    _createElementVNode("small", _hoisted_17, _toDisplayString(_ctx.shotVideoProgressText(_ctx.shot)), 1 /* TEXT */)
                  ]),
                  (_ctx.shotVideoRetrievalPending(_ctx.shot))
                    ? (_openBlock(), _createElementBlock("small", _hoisted_18, "视频已经生成，保存到本地后即可预览；拉回失败会自动重试。"))
                    : (_openBlock(), _createElementBlock("small", _hoisted_19, [
                        _createTextVNode("已提交" + _toDisplayString(_ctx.shotVideoSettingsSummary(_ctx.shot)) + "，正在等待出片并自动拉回", 1 /* TEXT */),
                        _cache[7] || (_cache[7] = _createElementVNode("br", null, null, -1 /* CACHED */)),
                        _cache[8] || (_cache[8] = _createTextVNode("(生成可能较久，可去忙别的)"))
                      ]))
                ]))
              : (_ctx.shotVideoStatus(_ctx.shot.no) === 'failed' && _ctx.shotCanvasDraftQuote(_ctx.shot))
                ? (_openBlock(), _createElementBlock("div", _hoisted_20, [
                    _createVNode(_component_el_icon, null, {
                      default: _withCtx(() => [
                        _createVNode(_component_Wallet)
                      ]),
                      _: 1 /* STABLE */
                    }),
                    _cache[9] || (_cache[9] = _createElementVNode("span", null, "草稿待确认报价", -1 /* CACHED */)),
                    _createElementVNode("small", null, _toDisplayString(_ctx.shotVideoFailureReason(_ctx.shot)), 1 /* TEXT */),
                    _cache[10] || (_cache[10] = _createElementVNode("small", null, "可在即梦画布打开已保存的分镜，按报价继续生成。", -1 /* CACHED */))
                  ]))
                : (_ctx.shotVideoStatus(_ctx.shot.no) === 'failed')
                  ? (_openBlock(), _createElementBlock("div", _hoisted_21, [
                      _createVNode(_component_el_icon, null, {
                        default: _withCtx(() => [
                          _createVNode(_component_WarningFilled)
                        ]),
                        _: 1 /* STABLE */
                      }),
                      _cache[12] || (_cache[12] = _createElementVNode("span", null, "视频生成失败", -1 /* CACHED */)),
                      _createElementVNode("small", {
                        class: "shot-video-failure-reason",
                        title: _ctx.shotVideoFailureReason(_ctx.shot)
                      }, [
                        _cache[11] || (_cache[11] = _createElementVNode("strong", null, "失败原因：", -1 /* CACHED */)),
                        _createTextVNode(_toDisplayString(_ctx.shotVideoFailureReason(_ctx.shot)), 1 /* TEXT */)
                      ], 8 /* PROPS */, _hoisted_22),
                      (_ctx.shotVideoPointsText(_ctx.shot))
                        ? (_openBlock(), _createElementBlock("small", _hoisted_23, _toDisplayString(_ctx.shotVideoPointsText(_ctx.shot)), 1 /* TEXT */))
                        : _createCommentVNode("v-if", true),
                      _cache[13] || (_cache[13] = _createElementVNode("small", null, "可先点「重新抓取」，仍失败再重新生成", -1 /* CACHED */))
                    ]))
                  : (_openBlock(), _createElementBlock("div", _hoisted_24, [
                      _createVNode(_component_el_icon, null, {
                        default: _withCtx(() => [
                          _createVNode(_component_VideoPlay)
                        ]),
                        _: 1 /* STABLE */
                      }),
                      _cache[16] || (_cache[16] = _createElementVNode("span", null, "视频区", -1 /* CACHED */)),
                      _createElementVNode("small", null, [
                        _cache[14] || (_cache[14] = _createTextVNode("把左侧匹配到的元素图作参考图，")),
                        _cache[15] || (_cache[15] = _createElementVNode("br", null, null, -1 /* CACHED */)),
                        _createTextVNode("连同分镜提示词发给" + _toDisplayString(_ctx.shotVideoSettingsSummary(_ctx.shot)) + "生成", 1 /* TEXT */)
                      ])
                    ]))
    ]),
    _createElementVNode("div", _hoisted_25, [
      _createVNode(_component_el_button, {
        size: "small",
        plain: "",
        class: _normalizeClass(['video-attention-button', { active: _ctx.isShotAttentionMarked(_ctx.shot) }]),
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
          _createElementVNode("span", null, _toDisplayString(_ctx.isShotAttentionMarked(_ctx.shot) ? '已标注待处理' : '标注待处理'), 1 /* TEXT */)
        ]),
        _: 1 /* STABLE */
      }, 8 /* PROPS */, ["class", "title", "aria-label", "disabled", "onClick"]),
      _createVNode(_component_el_button, {
        size: "small",
        onClick: $event => ($event.currentTarget.querySelector('input').click())
      }, {
        default: _withCtx(() => [
          _createVNode(_component_el_icon, null, {
            default: _withCtx(() => [
              _createVNode(_component_UploadFilled)
            ]),
            _: 1 /* STABLE */
          }),
          _cache[17] || (_cache[17] = _createElementVNode("span", null, "导入本地预览", -1 /* CACHED */)),
          _createElementVNode("input", {
            type: "file",
            accept: "video/*",
            hidden: "",
            onChange: $event => (_ctx.onPickShotVideo($event, _ctx.shot.no))
          }, null, 40 /* PROPS, NEED_HYDRATION */, _hoisted_26)
        ]),
        _: 1 /* STABLE */,
        __: [17]
      }, 8 /* PROPS */, ["onClick"]),
      (_ctx.shotVideoUrl(_ctx.shot.no))
        ? (_openBlock(), _createBlock(_component_el_button, {
            key: 0,
            size: "small",
            text: "",
            onClick: $event => (_ctx.clearShotVideo(_ctx.shot.no))
          }, {
            default: _withCtx(() => _cache[18] || (_cache[18] = [
              _createTextVNode("清除")
            ])),
            _: 1 /* STABLE */,
            __: [18]
          }, 8 /* PROPS */, ["onClick"]))
        : _createCommentVNode("v-if", true),
      (_ctx.shotVideoUrl(_ctx.shot.no))
        ? (_openBlock(), _createBlock(_component_el_button, {
            key: 1,
            size: "small",
            text: "",
            title: "截取本镜多张画面，默认用于下一分镜，也可选择其他分镜",
            onClick: $event => (_ctx.openTailFramePickerFromShot(_ctx.shot.no))
          }, {
            default: _withCtx(() => [
              _createVNode(_component_el_icon, null, {
                default: _withCtx(() => [
                  _createVNode(_component_Camera)
                ]),
                _: 1 /* STABLE */
              }),
              _cache[19] || (_cache[19] = _createElementVNode("span", null, "截帧参考", -1 /* CACHED */))
            ]),
            _: 1 /* STABLE */,
            __: [19]
          }, 8 /* PROPS */, ["onClick"]))
        : _createCommentVNode("v-if", true),
      (_ctx.shotVideoUrl(_ctx.shot.no))
        ? (_openBlock(), _createBlock(_component_el_button, {
            key: 2,
            size: "small",
            text: "",
            title: "查看该镜头的历史生成版本，可恢复到任意一版",
            onClick: $event => (_ctx.openVideoHistory(_ctx.project.id, _ctx.sbEpisodeId, _ctx.shot.no, '镜头 ' + _ctx.shot.no + (_ctx.shot.title ? '：' + _ctx.shot.title : '')))
          }, {
            default: _withCtx(() => [
              _createVNode(_component_el_icon, null, {
                default: _withCtx(() => [
                  _createVNode(_component_Histogram)
                ]),
                _: 1 /* STABLE */
              }),
              _cache[20] || (_cache[20] = _createElementVNode("span", null, "历史版本", -1 /* CACHED */))
            ]),
            _: 1 /* STABLE */,
            __: [20]
          }, 8 /* PROPS */, ["onClick"]))
        : _createCommentVNode("v-if", true),
      (_ctx.shotVideoStatus(_ctx.shot.no) === 'queued' || (_ctx.shotVideoStatus(_ctx.shot.no) === 'failed' && !_ctx.shotCanvasDraftQuote(_ctx.shot)) || _ctx.shotVideoStatus(_ctx.shot.no) === 'generating')
        ? (_openBlock(), _createBlock(_component_el_button, {
            key: 3,
            size: "small",
            text: "",
            onClick: $event => (_ctx.refetchShotVideo(_ctx.shot.no)),
            title: "强制重新拉取一次，防漏抓"
          }, {
            default: _withCtx(() => [
              _createVNode(_component_el_icon, null, {
                default: _withCtx(() => [
                  _createVNode(_component_Refresh)
                ]),
                _: 1 /* STABLE */
              }),
              _cache[21] || (_cache[21] = _createElementVNode("span", null, "重新抓取", -1 /* CACHED */))
            ]),
            _: 1 /* STABLE */,
            __: [21]
          }, 8 /* PROPS */, ["onClick"]))
        : _createCommentVNode("v-if", true),
      (_ctx.shotVideoStatus(_ctx.shot.no) === 'queued' || _ctx.shotVideoStatus(_ctx.shot.no) === 'generating')
        ? (_openBlock(), _createBlock(_component_el_button, {
            key: 4,
            size: "small",
            text: "",
            type: "danger",
            onClick: $event => (_ctx.cancelShotQueue(_ctx.shot.no)),
            title: "强制移除该镜头的本地排队与结果追踪；平台已接收的生成可能仍会继续，但软件不再自动抓取"
          }, {
            default: _withCtx(() => [
              _createVNode(_component_el_icon, null, {
                default: _withCtx(() => [
                  _createVNode(_component_Close)
                ]),
                _: 1 /* STABLE */
              }),
              _cache[22] || (_cache[22] = _createElementVNode("span", null, "强制移除", -1 /* CACHED */))
            ]),
            _: 1 /* STABLE */,
            __: [22]
          }, 8 /* PROPS */, ["onClick"]))
        : _createCommentVNode("v-if", true),
      _createVNode(_component_el_button, {
        size: "small",
        onClick: $event => (_ctx.openRangeSequentialDialog(_ctx.shot.no)),
        title: "从当前镜头开始，选择一段范围做首尾帧连续生成；已有任务时会自动排队"
      }, {
        default: _withCtx(() => [
          _createVNode(_component_el_icon, null, {
            default: _withCtx(() => [
              _createVNode(_component_Film)
            ]),
            _: 1 /* STABLE */
          }),
          _createElementVNode("span", null, _toDisplayString(_ctx.sequentialRunning ? '追加首尾帧' : '首尾帧连续生成'), 1 /* TEXT */)
        ]),
        _: 1 /* STABLE */
      }, 8 /* PROPS */, ["onClick"]),
      _createVNode(_component_el_button, {
        size: "small",
        type: "primary",
        disabled: _ctx.shotVideoStatus(_ctx.shot.no) === 'queued' || _ctx.shotVideoStatus(_ctx.shot.no) === 'generating',
        loading: _ctx.shotVideoStatus(_ctx.shot.no) === 'generating',
        onClick: $event => (_ctx.generateShotVideo(_ctx.shot))
      }, {
        default: _withCtx(() => [
          _createVNode(_component_el_icon, null, {
            default: _withCtx(() => [
              _createVNode(_component_VideoCamera)
            ]),
            _: 1 /* STABLE */
          }),
          _createElementVNode("span", null, _toDisplayString(_ctx.shotVideoStatus(_ctx.shot.no) === 'generating' ? '提交中' : (_ctx.shotVideoStatus(_ctx.shot.no) === 'queued' ? (_ctx.shotVideoNeedsReconciliation(_ctx.shot) ? _ctx.shotVideoReconciliationTitle(_ctx.shot) : '等待出片') : (_ctx.shotVideoStatus(_ctx.shot.no) === 'failed' || _ctx.shotVideoUrl(_ctx.shot.no) ? '重新生成视频' : '生成视频'))), 1 /* TEXT */)
        ]),
        _: 1 /* STABLE */
      }, 8 /* PROPS */, ["disabled", "loading", "onClick"])
    ])
  ], 64 /* STABLE_FRAGMENT */))
}})(window.Vue);
window.ShotPanelRender.materials=(function(Vue){const { createElementVNode: _createElementVNode, createTextVNode: _createTextVNode, resolveComponent: _resolveComponent, withCtx: _withCtx, createVNode: _createVNode, toDisplayString: _toDisplayString, openBlock: _openBlock, createElementBlock: _createElementBlock, createCommentVNode: _createCommentVNode, withModifiers: _withModifiers, withKeys: _withKeys, Teleport: _Teleport, createBlock: _createBlock, Fragment: _Fragment } = Vue

const _hoisted_1 = { key: 0 }
const _hoisted_2 = { key: 1 }
const _hoisted_3 = ["onKeydown"]
const _hoisted_4 = {
  class: "material-capture-progress",
  role: "status"
}

return function render(_ctx, _cache) {
  const _component_el_radio_button = _resolveComponent("el-radio-button")
  const _component_el_radio_group = _resolveComponent("el-radio-group")
  const _component_el_form_item = _resolveComponent("el-form-item")
  const _component_el_input_number = _resolveComponent("el-input-number")
  const _component_el_input = _resolveComponent("el-input")
  const _component_el_form = _resolveComponent("el-form")
  const _component_el_button = _resolveComponent("el-button")
  const _component_el_dialog = _resolveComponent("el-dialog")

  return (_openBlock(), _createElementBlock(_Fragment, null, [
    _createVNode(_component_el_dialog, {
      modelValue: _ctx.materialScreenshots.visible,
      "onUpdate:modelValue": $event => ((_ctx.materialScreenshots.visible) = $event),
      title: "一键截图 · 提交材料",
      width: "480px",
      "append-to-body": ""
    }, {
      footer: _withCtx(() => [
        _createVNode(_component_el_button, {
          onClick: $event => (_ctx.materialScreenshots.visible = false)
        }, {
          default: _withCtx(() => _cache[5] || (_cache[5] = [
            _createTextVNode("取消")
          ])),
          _: 1 /* STABLE */,
          __: [5]
        }, 8 /* PROPS */, ["onClick"]),
        _createVNode(_component_el_button, {
          type: "primary",
          disabled: !_ctx.materialScreenshotPlan.shots.length,
          onClick: $event => (_ctx.runMaterialScreenshots())
        }, {
          default: _withCtx(() => _cache[6] || (_cache[6] = [
            _createTextVNode("选择保存位置并截图")
          ])),
          _: 1 /* STABLE */,
          __: [6]
        }, 8 /* PROPS */, ["disabled", "onClick"])
      ]),
      default: _withCtx(() => [
        _cache[7] || (_cache[7] = _createElementVNode("p", null, "自动截取不同镜头，保存为 PNG 图片。", -1 /* CACHED */)),
        _createVNode(_component_el_form, { "label-position": "top" }, {
          default: _withCtx(() => [
            _createVNode(_component_el_form_item, { label: "截图内容" }, {
              default: _withCtx(() => [
                _createVNode(_component_el_radio_group, {
                  modelValue: _ctx.materialScreenshots.mode,
                  "onUpdate:modelValue": $event => ((_ctx.materialScreenshots.mode) = $event)
                }, {
                  default: _withCtx(() => [
                    _createVNode(_component_el_radio_button, { label: "both" }, {
                      default: _withCtx(() => _cache[0] || (_cache[0] = [
                        _createTextVNode("两类都要")
                      ])),
                      _: 1 /* STABLE */,
                      __: [0]
                    }),
                    _createVNode(_component_el_radio_button, { label: "shots" }, {
                      default: _withCtx(() => _cache[1] || (_cache[1] = [
                        _createTextVNode("分镜正文＋视频")
                      ])),
                      _: 1 /* STABLE */,
                      __: [1]
                    }),
                    _createVNode(_component_el_radio_button, { label: "overview" }, {
                      default: _withCtx(() => _cache[2] || (_cache[2] = [
                        _createTextVNode("视频总览")
                      ])),
                      _: 1 /* STABLE */,
                      __: [2]
                    })
                  ]),
                  _: 1 /* STABLE */
                }, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue"])
              ]),
              _: 1 /* STABLE */
            }),
            _createVNode(_component_el_form_item, { label: "每类张数" }, {
              default: _withCtx(() => [
                _createVNode(_component_el_input_number, {
                  modelValue: _ctx.materialScreenshots.count,
                  "onUpdate:modelValue": $event => ((_ctx.materialScreenshots.count) = $event),
                  min: 1,
                  max: 50,
                  precision: 0
                }, null, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue"])
              ]),
              _: 1 /* STABLE */
            }),
            _createVNode(_component_el_form_item, { label: "截图名字（选填）" }, {
              default: _withCtx(() => [
                _createVNode(_component_el_input, {
                  modelValue: _ctx.materialScreenshots.name,
                  "onUpdate:modelValue": $event => ((_ctx.materialScreenshots.name) = $event),
                  maxlength: "80",
                  clearable: "",
                  placeholder: "例如：牛来；留空使用“截图”",
                  "aria-label": "截图名字"
                }, null, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue"]),
                _createElementVNode("small", null, "文件名示例：" + _toDisplayString(_ctx.materialScreenshotNamePreview) + "，后续按 2、3… 连续编号", 1 /* TEXT */)
              ]),
              _: 1 /* STABLE */
            })
          ]),
          _: 1 /* STABLE */
        }),
        _createElementVNode("p", null, [
          _cache[3] || (_cache[3] = _createTextVNode("本次可截：")),
          (_ctx.materialScreenshots.mode !== 'overview')
            ? (_openBlock(), _createElementBlock("span", _hoisted_1, "分镜 " + _toDisplayString(_ctx.materialScreenshotPlan.shots.length) + " 张 ", 1 /* TEXT */))
            : _createCommentVNode("v-if", true),
          (_ctx.materialScreenshots.mode !== 'shots')
            ? (_openBlock(), _createElementBlock("span", _hoisted_2, "视频总览 " + _toDisplayString(_ctx.materialScreenshotPlan.pages.length) + " 张", 1 /* TEXT */))
            : _createCommentVNode("v-if", true),
          _cache[4] || (_cache[4] = _createTextVNode("。内容不足时不重复凑数。"))
        ]),
        _cache[8] || (_cache[8] = _createElementVNode("p", null, "点击下方按钮，自选保存文件夹。截图会放入新建的“材料截图”子文件夹。", -1 /* CACHED */))
      ]),
      _: 1 /* STABLE */,
      __: [7,8]
    }, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue"]),
    (_openBlock(), _createBlock(_Teleport, { to: "body" }, [
      (_ctx.materialScreenshots.busy)
        ? (_openBlock(), _createElementBlock("div", {
            key: 0,
            class: "material-capture-blocker",
            onKeydown: _withKeys(_withModifiers(_ctx.stopMaterialScreenshots, ["stop"]), ["esc"]),
            tabindex: "0"
          }, [
            _createElementVNode("div", _hoisted_4, [
              _createElementVNode("span", null, "正在保存截图 " + _toDisplayString(_ctx.materialScreenshots.done) + " / " + _toDisplayString(_ctx.materialScreenshots.total) + "，请保持窗口可见", 1 /* TEXT */),
              _createVNode(_component_el_button, {
                size: "small",
                onClick: _ctx.stopMaterialScreenshots,
                disabled: _ctx.materialScreenshots.cancelled
              }, {
                default: _withCtx(() => [
                  _createTextVNode(_toDisplayString(_ctx.materialScreenshots.cancelled ? '正在停止…' : '停止'), 1 /* TEXT */)
                ]),
                _: 1 /* STABLE */
              }, 8 /* PROPS */, ["onClick", "disabled"])
            ])
          ], 40 /* PROPS, NEED_HYDRATION */, _hoisted_3))
        : _createCommentVNode("v-if", true)
    ]))
  ], 64 /* STABLE_FRAGMENT */))
}})(window.Vue);
window.ShotPanelRender.mediaDialogs=(function(Vue){const { toDisplayString: _toDisplayString, createElementVNode: _createElementVNode, renderList: _renderList, Fragment: _Fragment, openBlock: _openBlock, createElementBlock: _createElementBlock, resolveComponent: _resolveComponent, createBlock: _createBlock, withCtx: _withCtx, createVNode: _createVNode, createTextVNode: _createTextVNode, normalizeClass: _normalizeClass, createCommentVNode: _createCommentVNode, withModifiers: _withModifiers, resolveDirective: _resolveDirective, withDirectives: _withDirectives } = Vue

const _hoisted_1 = { class: "tail-frame-picker" }
const _hoisted_2 = { class: "tail-frame-target-row" }
const _hoisted_3 = ["src", "onLoadedmetadata", "onTimeupdate", "onSeeked"]
const _hoisted_4 = { class: "tail-frame-name-row" }
const _hoisted_5 = { class: "tail-frame-controls" }
const _hoisted_6 = { class: "tail-frame-capture-row" }
const _hoisted_7 = { class: "tail-frame-capture-row" }
const _hoisted_8 = {
  key: 0,
  class: "tail-frame-gallery",
  "aria-label": "已截取的参考图"
}
const _hoisted_9 = ["aria-label", "onClick"]
const _hoisted_10 = ["src", "alt"]
const _hoisted_11 = { class: "tail-frame-time" }
const _hoisted_12 = { class: "tail-frame-card-actions" }
const _hoisted_13 = { "element-loading-text": "处理中…" }
const _hoisted_14 = {
  key: 0,
  class: "video-history-stats"
}
const _hoisted_15 = { class: "video-history-stats-size" }
const _hoisted_16 = {
  key: 1,
  class: "video-history-empty"
}
const _hoisted_17 = {
  key: 2,
  class: "video-history-list"
}
const _hoisted_18 = ["src", "aria-label", "onLoadedmetadata", "onDragstart", "onClick"]
const _hoisted_19 = { class: "video-history-details" }
const _hoisted_20 = { class: "video-history-index" }
const _hoisted_21 = { class: "video-history-meta" }
const _hoisted_22 = ["title"]
const _hoisted_23 = { class: "video-history-size" }
const _hoisted_24 = { class: "video-history-actions" }

return function render(_ctx, _cache) {
  const _component_el_option = _resolveComponent("el-option")
  const _component_el_select = _resolveComponent("el-select")
  const _component_el_input = _resolveComponent("el-input")
  const _component_el_slider = _resolveComponent("el-slider")
  const _component_Camera = _resolveComponent("Camera")
  const _component_el_icon = _resolveComponent("el-icon")
  const _component_el_button = _resolveComponent("el-button")
  const _component_el_radio = _resolveComponent("el-radio")
  const _component_el_radio_group = _resolveComponent("el-radio-group")
  const _component_Delete = _resolveComponent("Delete")
  const _component_Select = _resolveComponent("Select")
  const _component_el_dialog = _resolveComponent("el-dialog")
  const _component_VideoPlay = _resolveComponent("VideoPlay")
  const _directive_loading = _resolveDirective("loading")

  return (_openBlock(), _createElementBlock(_Fragment, null, [
    _createVNode(_component_el_dialog, {
      modelValue: _ctx.tailFramePicker.visible,
      "onUpdate:modelValue": $event => ((_ctx.tailFramePicker.visible) = $event),
      title: "截取视频参考图",
      class: "tail-frame-dialog",
      width: "min(960px, 94vw)",
      top: "5vh",
      "destroy-on-close": "",
      "close-on-click-modal": false,
      "close-on-press-escape": !_ctx.tailFramePicker.saving && !_ctx.tailFramePicker.capturing,
      "show-close": !_ctx.tailFramePicker.saving && !_ctx.tailFramePicker.capturing,
      onClosed: $event => (_ctx.tailFramePicker.frames = [])
    }, {
      footer: _withCtx(() => [
        _createVNode(_component_el_button, {
          disabled: _ctx.tailFramePicker.saving || _ctx.tailFramePicker.capturing,
          onClick: $event => (_ctx.tailFramePicker.visible = false)
        }, {
          default: _withCtx(() => _cache[7] || (_cache[7] = [
            _createTextVNode("取消")
          ])),
          _: 1 /* STABLE */,
          __: [7]
        }, 8 /* PROPS */, ["disabled", "onClick"]),
        _createVNode(_component_el_button, {
          type: "primary",
          loading: _ctx.tailFramePicker.saving,
          disabled: _ctx.tailFramePicker.capturing || _ctx.tailFramePicker.targetShotNo == null,
          onClick: _ctx.saveTailFramePicker
        }, {
          default: _withCtx(() => [
            _createVNode(_component_el_icon, null, {
              default: _withCtx(() => [
                _createVNode(_component_Select)
              ]),
              _: 1 /* STABLE */
            }),
            _createElementVNode("span", null, _toDisplayString(_ctx.tailFramePicker.frames.length ? '保存 ' + _ctx.tailFramePicker.frames.length + ' 张到镜头 ' + _ctx.tailFramePicker.targetShotNo : '截取并设为开场帧'), 1 /* TEXT */)
          ]),
          _: 1 /* STABLE */
        }, 8 /* PROPS */, ["loading", "disabled", "onClick"])
      ]),
      default: _withCtx(() => [
        _createElementVNode("div", _hoisted_1, [
          _createElementVNode("div", _hoisted_2, [
            _createElementVNode("span", null, "来源：镜头 " + _toDisplayString(_ctx.tailFramePicker.fromShotNo), 1 /* TEXT */),
            _cache[0] || (_cache[0] = _createElementVNode("label", { for: "tail-frame-target" }, "目标分镜", -1 /* CACHED */)),
            _createVNode(_component_el_select, {
              id: "tail-frame-target",
              modelValue: _ctx.tailFramePicker.targetShotNo,
              "onUpdate:modelValue": $event => ((_ctx.tailFramePicker.targetShotNo) = $event),
              filterable: "",
              placeholder: "选择本集分镜",
              disabled: _ctx.tailFramePicker.saving || _ctx.tailFramePicker.capturing,
              onChange: _ctx.changeTailFrameTarget
            }, {
              default: _withCtx(() => [
                (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.tailFrameTargetOptions(), (target) => {
                  return (_openBlock(), _createBlock(_component_el_option, {
                    key: target.value,
                    label: target.label,
                    value: target.value
                  }, null, 8 /* PROPS */, ["label", "value"]))
                }), 128 /* KEYED_FRAGMENT */))
              ]),
              _: 1 /* STABLE */
            }, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue", "disabled", "onChange"])
          ]),
          _createElementVNode("video", {
            ref: "tailFramePickerVideo",
            class: "tail-frame-video",
            src: _ctx.tailFramePicker.videoUrl,
            controls: "",
            preload: "auto",
            onLoadedmetadata: _ctx.onTailFramePickerLoaded,
            onTimeupdate: _ctx.onTailFramePickerTimeUpdate,
            onSeeked: _ctx.onTailFramePickerTimeUpdate
          }, null, 40 /* PROPS, NEED_HYDRATION */, _hoisted_3),
          _createElementVNode("div", _hoisted_4, [
            _cache[1] || (_cache[1] = _createElementVNode("span", null, "截图名称", -1 /* CACHED */)),
            _createVNode(_component_el_input, {
              modelValue: _ctx.tailFramePicker.frameName,
              "onUpdate:modelValue": $event => ((_ctx.tailFramePicker.frameName) = $event),
              disabled: _ctx.tailFramePicker.saving || _ctx.tailFramePicker.capturing,
              maxlength: "40",
              "show-word-limit": "",
              placeholder: "例如：人物站位 / 初始画面 / 开场参考图"
            }, null, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue", "disabled"])
          ]),
          _createElementVNode("div", _hoisted_5, [
            _createElementVNode("span", null, "镜头 " + _toDisplayString(_ctx.tailFramePicker.fromShotNo) + " → " + _toDisplayString(_ctx.tailFramePicker.targetShotNo == null ? '请选择目标分镜' : '镜头 ' + _ctx.tailFramePicker.targetShotNo), 1 /* TEXT */),
            _createVNode(_component_el_slider, {
              modelValue: _ctx.tailFramePicker.currentTime,
              "onUpdate:modelValue": $event => ((_ctx.tailFramePicker.currentTime) = $event),
              min: 0,
              max: Math.max(_ctx.tailFramePicker.duration || 0, 0.1),
              step: 0.04,
              "show-tooltip": false,
              disabled: _ctx.tailFramePicker.saving || _ctx.tailFramePicker.capturing,
              onInput: _ctx.seekTailFramePicker
            }, null, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue", "max", "disabled", "onInput"]),
            _createElementVNode("span", null, _toDisplayString(_ctx.formatTailFrameTime(_ctx.tailFramePicker.currentTime)) + " / " + _toDisplayString(_ctx.formatTailFrameTime(_ctx.tailFramePicker.duration)), 1 /* TEXT */)
          ]),
          _createElementVNode("div", _hoisted_6, [
            _createVNode(_component_el_button, {
              loading: _ctx.tailFramePicker.capturing,
              disabled: _ctx.tailFramePicker.saving,
              onClick: _ctx.captureTailFramePicker
            }, {
              default: _withCtx(() => [
                _createVNode(_component_el_icon, null, {
                  default: _withCtx(() => [
                    _createVNode(_component_Camera)
                  ]),
                  _: 1 /* STABLE */
                }),
                _cache[2] || (_cache[2] = _createElementVNode("span", null, "截取当前画面", -1 /* CACHED */))
              ]),
              _: 1 /* STABLE */,
              __: [2]
            }, 8 /* PROPS */, ["loading", "disabled", "onClick"]),
            _createElementVNode("span", null, "已选 " + _toDisplayString(_ctx.tailFramePicker.frames.length) + " 张", 1 /* TEXT */)
          ]),
          _cache[6] || (_cache[6] = _createElementVNode("p", { class: "tail-frame-hint" }, "默认用于下一分镜，也可选择本集任意分镜。拖动进度截取多张图片，选一张作为目标分镜的开场帧，其余作为参考图；点击缩略图可放大。", -1 /* CACHED */)),
          _createElementVNode("div", _hoisted_7, [
            _cache[5] || (_cache[5] = _createElementVNode("span", null, "保存方式", -1 /* CACHED */)),
            _createVNode(_component_el_radio_group, {
              modelValue: _ctx.tailFramePicker.saveMode,
              "onUpdate:modelValue": $event => ((_ctx.tailFramePicker.saveMode) = $event),
              disabled: _ctx.tailFramePicker.saving || _ctx.tailFramePicker.capturing
            }, {
              default: _withCtx(() => [
                _createVNode(_component_el_radio, { value: "append" }, {
                  default: _withCtx(() => _cache[3] || (_cache[3] = [
                    _createTextVNode("保留目标原有参考图")
                  ])),
                  _: 1 /* STABLE */,
                  __: [3]
                }),
                _createVNode(_component_el_radio, { value: "replace" }, {
                  default: _withCtx(() => _cache[4] || (_cache[4] = [
                    _createTextVNode("替换目标参考图")
                  ])),
                  _: 1 /* STABLE */,
                  __: [4]
                })
              ]),
              _: 1 /* STABLE */
            }, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue", "disabled"])
          ]),
          (_ctx.tailFramePicker.frames.length)
            ? (_openBlock(), _createElementBlock("div", _hoisted_8, [
                (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.tailFramePicker.frames, (frame, index) => {
                  return (_openBlock(), _createElementBlock("article", {
                    key: index,
                    class: _normalizeClass(["tail-frame-card", { 'is-opener': _ctx.tailFramePicker.openerIndex === index }])
                  }, [
                    _createElementVNode("button", {
                      type: "button",
                      class: "tail-frame-preview",
                      "aria-label": '预览参考图 ' + (index + 1),
                      onClick: $event => (_ctx.lightboxSrc = frame.imageDataUrl || frame.url)
                    }, [
                      _createElementVNode("img", {
                        src: frame.imageDataUrl || frame.url,
                        alt: frame.name
                      }, null, 8 /* PROPS */, _hoisted_10),
                      _createElementVNode("span", _hoisted_11, _toDisplayString(frame.time == null ? '已保存' : _ctx.formatTailFrameTime(frame.time)), 1 /* TEXT */)
                    ], 8 /* PROPS */, _hoisted_9),
                    _createVNode(_component_el_input, {
                      modelValue: frame.name,
                      "onUpdate:modelValue": $event => ((frame.name) = $event),
                      size: "small",
                      maxlength: "40",
                      "aria-label": '参考图 ' + (index + 1) + ' 名称',
                      disabled: _ctx.tailFramePicker.saving || _ctx.tailFramePicker.capturing
                    }, null, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue", "aria-label", "disabled"]),
                    _createElementVNode("div", _hoisted_12, [
                      _createVNode(_component_el_button, {
                        size: "small",
                        type: _ctx.tailFramePicker.openerIndex === index ? 'primary' : 'default',
                        "aria-pressed": _ctx.tailFramePicker.openerIndex === index,
                        disabled: _ctx.tailFramePicker.saving || _ctx.tailFramePicker.capturing,
                        onClick: $event => (_ctx.tailFramePicker.openerIndex = index)
                      }, {
                        default: _withCtx(() => [
                          _createTextVNode(_toDisplayString(_ctx.tailFramePicker.openerIndex === index ? '开场帧' : '设为开场帧'), 1 /* TEXT */)
                        ]),
                        _: 2 /* DYNAMIC */
                      }, 1032 /* PROPS, DYNAMIC_SLOTS */, ["type", "aria-pressed", "disabled", "onClick"]),
                      _createVNode(_component_el_button, {
                        size: "small",
                        text: "",
                        type: "danger",
                        "aria-label": '删除参考图 ' + (index + 1),
                        disabled: _ctx.tailFramePicker.saving || _ctx.tailFramePicker.capturing,
                        onClick: $event => (_ctx.removeTailFramePicker(index))
                      }, {
                        default: _withCtx(() => [
                          _createVNode(_component_el_icon, null, {
                            default: _withCtx(() => [
                              _createVNode(_component_Delete)
                            ]),
                            _: 1 /* STABLE */
                          })
                        ]),
                        _: 2 /* DYNAMIC */
                      }, 1032 /* PROPS, DYNAMIC_SLOTS */, ["aria-label", "disabled", "onClick"])
                    ])
                  ], 2 /* CLASS */))
                }), 128 /* KEYED_FRAGMENT */))
              ]))
            : _createCommentVNode("v-if", true)
        ])
      ]),
      _: 1 /* STABLE */
    }, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue", "close-on-press-escape", "show-close", "onClosed"]),
    _createCommentVNode(" 视频历史记录对话框 "),
    _createVNode(_component_el_dialog, {
      modelValue: _ctx.historyDialog.visible,
      "onUpdate:modelValue": $event => ((_ctx.historyDialog.visible) = $event),
      title: '历史版本 · ' + _ctx.historyDialog.shotTitle,
      width: "720px",
      "close-on-click-modal": !_ctx.historyDialog.restoring,
      "close-on-press-escape": !_ctx.historyDialog.restoring,
      "destroy-on-close": "",
      class: "video-history-dialog"
    }, {
      footer: _withCtx(() => [
        (_ctx.historyDialog.versions.length)
          ? (_openBlock(), _createBlock(_component_el_button, {
              key: 0,
              text: "",
              type: "danger",
              disabled: _ctx.historyDialog.loading || _ctx.historyDialog.restoring,
              onClick: _ctx.clearAllHistory
            }, {
              default: _withCtx(() => _cache[12] || (_cache[12] = [
                _createTextVNode("清空全部")
              ])),
              _: 1 /* STABLE */,
              __: [12]
            }, 8 /* PROPS */, ["disabled", "onClick"]))
          : _createCommentVNode("v-if", true),
        _createVNode(_component_el_button, {
          disabled: _ctx.historyDialog.restoring,
          onClick: _ctx.closeVideoHistory
        }, {
          default: _withCtx(() => _cache[13] || (_cache[13] = [
            _createTextVNode("关闭")
          ])),
          _: 1 /* STABLE */,
          __: [13]
        }, 8 /* PROPS */, ["disabled", "onClick"])
      ]),
      default: _withCtx(() => [
        _withDirectives((_openBlock(), _createElementBlock("div", _hoisted_13, [
          (_ctx.historyDialog.stats && _ctx.historyDialog.stats.count)
            ? (_openBlock(), _createElementBlock("p", _hoisted_14, [
                _cache[8] || (_cache[8] = _createTextVNode(" 已保存 ")),
                _createElementVNode("b", null, _toDisplayString(_ctx.historyDialog.stats.count), 1 /* TEXT */),
                _createTextVNode(" / " + _toDisplayString(_ctx.historyDialog.stats.maxCount) + " 个版本 ", 1 /* TEXT */),
                _createElementVNode("span", _hoisted_15, "（共 " + _toDisplayString(_ctx.historyDialog.stats.totalSizeFormatted) + "）", 1 /* TEXT */)
              ]))
            : _createCommentVNode("v-if", true),
          (!_ctx.historyDialog.loading && !_ctx.historyDialog.versions.length)
            ? (_openBlock(), _createElementBlock("div", _hoisted_16, [
                _createVNode(_component_el_icon, null, {
                  default: _withCtx(() => [
                    _createVNode(_component_VideoPlay)
                  ]),
                  _: 1 /* STABLE */
                }),
                _cache[9] || (_cache[9] = _createElementVNode("span", null, "暂无历史版本", -1 /* CACHED */)),
                _cache[10] || (_cache[10] = _createElementVNode("small", null, "每次重新生成视频时，旧版本会自动保存在这里", -1 /* CACHED */))
              ]))
            : (_openBlock(), _createElementBlock("ul", _hoisted_17, [
                (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.historyDialog.versions, (ver, idx) => {
                  return (_openBlock(), _createElementBlock("li", {
                    key: ver.timestamp,
                    class: "video-history-item"
                  }, [
                    _createElementVNode("video", {
                      class: "video-history-preview native-video-drag",
                      src: _ctx.historyVideoUrl(ver),
                      preload: "metadata",
                      controls: "",
                      muted: "",
                      playsinline: "",
                      draggable: "true",
                      title: "按住视频画面，可拖到微信、剪映或桌面",
                      "aria-label": '历史版本 ' + (_ctx.historyDialog.versions.length - idx) + ' 视频预览',
                      onLoadedmetadata: _ctx.prepareHistoryPreview,
                      onDragstart: $event => (_ctx.startHistoryVideoDrag($event, ver)),
                      onClick: _withModifiers(() => {}, ["stop"])
                    }, null, 40 /* PROPS, NEED_HYDRATION */, _hoisted_18),
                    _createElementVNode("span", _hoisted_19, [
                      _createElementVNode("span", _hoisted_20, "版本 " + _toDisplayString(_ctx.historyDialog.versions.length - idx), 1 /* TEXT */),
                      _createElementVNode("span", _hoisted_21, [
                        _createElementVNode("span", {
                          class: "video-history-time",
                          title: ver.createdAt
                        }, _toDisplayString(_ctx.formatDateTime(ver.createdAt)), 9 /* TEXT, PROPS */, _hoisted_22),
                        _createElementVNode("span", _hoisted_23, _toDisplayString(ver.sizeFormatted), 1 /* TEXT */)
                      ])
                    ]),
                    _createElementVNode("span", _hoisted_24, [
                      _createVNode(_component_el_button, {
                        size: "small",
                        type: "primary",
                        disabled: _ctx.historyDialog.restoring,
                        onClick: $event => (_ctx.restoreHistoryVersion(ver))
                      }, {
                        default: _withCtx(() => _cache[11] || (_cache[11] = [
                          _createTextVNode("恢复")
                        ])),
                        _: 2 /* DYNAMIC */,
                        __: [11]
                      }, 1032 /* PROPS, DYNAMIC_SLOTS */, ["disabled", "onClick"]),
                      _createVNode(_component_el_button, {
                        size: "small",
                        text: "",
                        type: "danger",
                        disabled: _ctx.historyDialog.restoring,
                        onClick: $event => (_ctx.deleteHistoryVersion(ver))
                      }, {
                        default: _withCtx(() => [
                          _createVNode(_component_el_icon, null, {
                            default: _withCtx(() => [
                              _createVNode(_component_Delete)
                            ]),
                            _: 1 /* STABLE */
                          })
                        ]),
                        _: 2 /* DYNAMIC */
                      }, 1032 /* PROPS, DYNAMIC_SLOTS */, ["disabled", "onClick"])
                    ])
                  ]))
                }), 128 /* KEYED_FRAGMENT */))
              ]))
        ])), [
          [_directive_loading, _ctx.historyDialog.loading || _ctx.historyDialog.restoring]
        ])
      ]),
      _: 1 /* STABLE */
    }, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue", "title", "close-on-click-modal", "close-on-press-escape"])
  ], 64 /* STABLE_FRAGMENT */))
}})(window.Vue);
window.ShotVideoOptions={"videoProviderOptions":[{"label":"小云雀","value":"xiaoyunque"},{"label":"即梦 CLI","value":"dreamina-cli"},{"label":"即梦画布 CLI","value":"dreamina-canvas"},{"label":"即梦 Agent","value":"dreamina-agent"},{"label":"LibTV CLI","value":"libtv-cli"},{"label":"UpDream","value":"updream"},{"label":"Seko","value":"seko"},{"label":"Neowow","value":"neowow"},{"label":"ComfyUI / LightX2V","value":"comfyui"},{"label":"RunningHub","value":"runninghub"},{"label":"内置视频模型","value":"builtin-server"},{"label":"视频 API","value":"video-api"}],"runningHubModelOptions":[{"label":"MiniMax H3 · RunningHub 工作流","value":"MiniMax H3 · RunningHub 工作流"}],"xiaoyunqueModelOptions":[{"label":"Seedance 2.0 Mini Lite（普通）","value":"Seedance_2.0_mini_lite"},{"label":"Seedance 2.0 Mini（VIP）","value":"Seedance_2.0_mini"},{"label":"Seedance 2.5（VIP）","value":"Seedance_2.5"},{"label":"Seedance 2.0 Direct（VIP）","value":"seedance2.0_direct"},{"label":"Seedance 2.0 Fast Direct（VIP）","value":"seedance2.0_fast_direct"},{"label":"Seedance 2.0 Vision（VIP）","value":"seedance2.0_vision"},{"label":"Seedance 2.0 Fast Vision（VIP）","value":"seedance2.0_fast_vision"},{"label":"Wan 3.0","value":"Wan_3.0"},{"label":"MiniMax H3","value":"MiniMax_H3"}],"dreaminaModelOptions":[{"label":"CLI 默认","value":""},{"label":"Seedance 2.5（VIP）","value":"seedance2.5"},{"label":"Seedance 2.0 mini","value":"seedance2.0mini"},{"label":"Seedance 2.0 Fast","value":"seedance2.0fast"},{"label":"Seedance 2.0","value":"seedance2.0"},{"label":"Seedance 2.0 Fast VIP","value":"seedance2.0fast_vip"},{"label":"Seedance 2.0 VIP","value":"seedance2.0_vip"}],"libtvModelOptions":[{"label":"Seedance 2.0 VIP","value":"Seedance 2.0 VIP"},{"label":"Seedance 2.0 Fast VIP","value":"Seedance 2.0 Fast VIP"},{"label":"Seedance 2.0 Mini","value":"Seedance 2.0 Mini"},{"label":"Seedance 2.5","value":"Seedance 2.5"},{"label":"Seedance 2.5（样片模式）","value":"Seedance 2.5（样片模式）"},{"label":"Minimax H3","value":"Minimax H3"},{"label":"Wan 3.0","value":"Wan 3.0"},{"label":"Wan 3.0 Prime","value":"Wan 3.0 Prime"}],"updreamModelOptions":[{"label":"Seedance 2.0 Fast","value":"sed2-fast"},{"label":"Seedance 2.0","value":"sed2"},{"label":"Seedance 2.0 Mini","value":"sed2-mini"},{"label":"Seedance 2.5","value":"sed2-5"},{"label":"Seedance 2.5（样片模式）","value":"sed2-5-draft"},{"label":"MiniMax H3","value":"hailuo-h3"},{"label":"Wan 3.0","value":"wan-3.0"}],"neowowModelOptions":[{"label":"Seedance 2.0","value":"neo-video-2-0"},{"label":"Seedance 2.0 fast","value":"neo-video-2-0-fast"},{"label":"Seedance 2.0 Mini","value":"doubao-seedance-2-0-mini-260615"},{"label":"Seedance 2.5","value":"doubao-seedance-2-5-260628"},{"label":"MiniMax H3","value":"MiniMax-H3"},{"label":"Wan 3.0","value":"wan3.0-video"}],"videoApiModelOptions":[{"label":"kling-O3","value":"kling-O3"},{"label":"sd-1080p","value":"sd-1080p"},{"label":"sd-2.0","value":"sd-2.0"},{"label":"sd-2.0-fast","value":"sd-2.0-fast"},{"label":"sd-2.5","value":"sd-2.5"},{"label":"sd-720p","value":"sd-720p"},{"label":"sdf-720p","value":"sdf-720p"}]};