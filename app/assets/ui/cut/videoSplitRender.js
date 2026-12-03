// Compiled offline from videoSplitView.js for the local content security policy.
const { createElementVNode : _createElementVNode, toDisplayString : _toDisplayString, normalizeClass : _normalizeClass, resolveComponent : _resolveComponent, createVNode : _createVNode, withCtx : _withCtx, openBlock : _openBlock, createElementBlock : _createElementBlock, createCommentVNode : _createCommentVNode, createTextVNode : _createTextVNode, renderList : _renderList, Fragment : _Fragment } = window.Vue;

const _hoisted_1 = {
  key: 0,
  class: "video-split-studio"
}
const _hoisted_2 = { class: "video-split-head" }
const _hoisted_3 = { class: "video-split-layout" }
const _hoisted_4 = { class: "video-split-source-panel" }
const _hoisted_5 = ["disabled", "onClick"]
const _hoisted_6 = { class: "video-split-file-icon" }
const _hoisted_7 = { class: "video-split-file-copy" }
const _hoisted_8 = {
  key: 0,
  class: "video-split-probe"
}
const _hoisted_9 = {
  key: 1,
  class: "video-split-source-meta"
}
const _hoisted_10 = {
  key: 2,
  class: "video-split-empty-source"
}
const _hoisted_11 = {
  key: 3,
  class: "video-split-source-files"
}
const _hoisted_12 = { class: "video-split-source-files-head" }
const _hoisted_13 = { class: "video-split-file-order" }
const _hoisted_14 = ["title"]
const _hoisted_15 = {
  key: 4,
  class: "video-split-rule-note",
  role: "alert"
}
const _hoisted_16 = {
  key: 5,
  class: "video-split-result-summary"
}
const _hoisted_17 = { class: "video-split-section-title" }
const _hoisted_18 = { class: "video-split-segment-list" }
const _hoisted_19 = { class: "video-split-episode-no" }
const _hoisted_20 = {
  key: 7,
  class: "video-split-result-summary"
}
const _hoisted_21 = { class: "video-split-section-title" }
const _hoisted_22 = { key: 0 }
const _hoisted_23 = ["title"]
const _hoisted_24 = { class: "video-split-segment-list" }
const _hoisted_25 = { class: "video-split-episode-no" }
const _hoisted_26 = { class: "video-split-controls-panel" }
const _hoisted_27 = { class: "video-split-fields" }
const _hoisted_28 = { class: "video-split-rule-head" }
const _hoisted_29 = { class: "video-split-rule-list" }
const _hoisted_30 = { class: "video-split-rule-range" }
const _hoisted_31 = { class: "video-split-rule-duration" }
const _hoisted_32 = { class: "video-split-minimum-field" }
const _hoisted_33 = { class: "video-split-number" }
const _hoisted_34 = { class: "video-split-rule-note" }
const _hoisted_35 = { class: "video-split-natural-row" }
const _hoisted_36 = { class: "video-split-natural-options" }
const _hoisted_37 = { class: "video-split-prefix-field" }
const _hoisted_38 = { class: "video-split-naming-preview" }
const _hoisted_39 = { class: "video-split-output-picker" }
const _hoisted_40 = { class: "video-split-action-bar" }

export function render(_ctx, _cache) {
  const _component_VideoCamera = _resolveComponent("VideoCamera")
  const _component_el_icon = _resolveComponent("el-icon")
  const _component_FolderOpened = _resolveComponent("FolderOpened")
  const _component_Loading = _resolveComponent("Loading")
  const _component_InfoFilled = _resolveComponent("InfoFilled")
  const _component_el_button = _resolveComponent("el-button")
  const _component_ArrowUp = _resolveComponent("ArrowUp")
  const _component_ArrowDown = _resolveComponent("ArrowDown")
  const _component_Close = _resolveComponent("Close")
  const _component_CircleCheckFilled = _resolveComponent("CircleCheckFilled")
  const _component_el_input_number = _resolveComponent("el-input-number")
  const _component_Plus = _resolveComponent("Plus")
  const _component_el_option = _resolveComponent("el-option")
  const _component_el_select = _resolveComponent("el-select")
  const _component_Delete = _resolveComponent("Delete")
  const _component_el_switch = _resolveComponent("el-switch")
  const _component_el_input = _resolveComponent("el-input")
  const _component_Scissor = _resolveComponent("Scissor")

  return (_ctx.view === 'split')
    ? (_openBlock(), _createElementBlock("section", _hoisted_1, [
        _createElementVNode("header", _hoisted_2, [
          _cache[1] || (_cache[1] = _createElementVNode("div", null, [
            _createElementVNode("span", { class: "video-split-overline" }, "LOCAL VIDEO TOOL"),
            _createElementVNode("h1", null, "一键切割"),
            _createElementVNode("p", null, "本地识别人声气口，直接切割原片，不重新编码。")
          ], -1 /* CACHED */)),
          _createElementVNode("div", {
            class: _normalizeClass(["video-split-head-status", { active: _ctx.splitStudio.splitting }])
          }, [
            _cache[0] || (_cache[0] = _createElementVNode("i", null, null, -1 /* CACHED */)),
            _createElementVNode("span", null, _toDisplayString(_ctx.splitStudio.splitting ? '正在处理' : _ctx.splitStudio.error ? '切割未完成' : _ctx.splitStudio.segments.length ? '切割完成' : '准备就绪'), 1 /* TEXT */)
          ], 2 /* CLASS */)
        ]),
        _createElementVNode("main", _hoisted_3, [
          _createElementVNode("section", _hoisted_4, [
            _cache[11] || (_cache[11] = _createElementVNode("div", { class: "video-split-section-title" }, [
              _createElementVNode("span", null, "视频来源"),
              _createElementVNode("small", null, "本地文件")
            ], -1 /* CACHED */)),
            _createElementVNode("button", {
              type: "button",
              class: "video-split-dropzone",
              disabled: _ctx.splitStudio.splitting,
              onClick: _ctx.chooseSplitVideo
            }, [
              _createElementVNode("span", _hoisted_6, [
                _createVNode(_component_el_icon, null, {
                  default: _withCtx(() => [
                    _createVNode(_component_VideoCamera)
                  ]),
                  _: 1 /* STABLE */
                })
              ]),
              _createElementVNode("span", _hoisted_7, [
                _createElementVNode("b", null, _toDisplayString(_ctx.splitStudio.sourceName || '选择要切割的视频'), 1 /* TEXT */),
                _createElementVNode("small", null, _toDisplayString(_ctx.splitStudio.sourceFiles.length ? '点击可继续添加视频' : '支持一次选择多个 MP4、MOV、MKV、AVI、WebM 文件'), 1 /* TEXT */)
              ]),
              _createVNode(_component_el_icon, null, {
                default: _withCtx(() => [
                  _createVNode(_component_FolderOpened)
                ]),
                _: 1 /* STABLE */
              })
            ], 8 /* PROPS */, _hoisted_5),
            (_ctx.splitStudio.probing)
              ? (_openBlock(), _createElementBlock("div", _hoisted_8, [
                  _createVNode(_component_el_icon, { class: "is-loading" }, {
                    default: _withCtx(() => [
                      _createVNode(_component_Loading)
                    ]),
                    _: 1 /* STABLE */
                  }),
                  _cache[2] || (_cache[2] = _createElementVNode("span", null, "正在读取视频时长…", -1 /* CACHED */))
                ]))
              : (_ctx.splitStudio.sourceFiles.length)
                ? (_openBlock(), _createElementBlock("div", _hoisted_9, [
                    _createElementVNode("span", null, [
                      _createElementVNode("b", null, _toDisplayString(_ctx.formatSplitDuration(_ctx.splitStudio.duration)), 1 /* TEXT */),
                      _cache[3] || (_cache[3] = _createElementVNode("small", null, "所选视频总时长", -1 /* CACHED */))
                    ]),
                    _createElementVNode("span", null, [
                      _createElementVNode("b", null, _toDisplayString(_ctx.splitStudio.sourceFiles.length) + " 个视频", 1 /* TEXT */),
                      _cache[4] || (_cache[4] = _createElementVNode("small", null, "按下方顺序连续切割", -1 /* CACHED */))
                    ])
                  ]))
                : (_openBlock(), _createElementBlock("div", _hoisted_10, [
                    _createVNode(_component_el_icon, null, {
                      default: _withCtx(() => [
                        _createVNode(_component_InfoFilled)
                      ]),
                      _: 1 /* STABLE */
                    }),
                    _cache[5] || (_cache[5] = _createElementVNode("span", null, "先选择一个视频文件", -1 /* CACHED */))
                  ])),
            (_ctx.splitStudio.sourceFiles.length)
              ? (_openBlock(), _createElementBlock("div", _hoisted_11, [
                  _createElementVNode("div", _hoisted_12, [
                    _cache[8] || (_cache[8] = _createElementVNode("span", null, "视频顺序", -1 /* CACHED */)),
                    _createElementVNode("div", null, [
                      _cache[7] || (_cache[7] = _createElementVNode("small", null, "先连起来，再统一分集", -1 /* CACHED */)),
                      _createVNode(_component_el_button, {
                        text: "",
                        type: "danger",
                        disabled: _ctx.splitStudio.splitting,
                        onClick: _ctx.clearSplitFiles
                      }, {
                        default: _withCtx(() => [...(_cache[6] || (_cache[6] = [
                          _createTextVNode("清空", -1 /* CACHED */)
                        ]))]),
                        _: 1 /* STABLE */
                      }, 8 /* PROPS */, ["disabled", "onClick"])
                    ])
                  ]),
                  (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.splitStudio.sourceFiles, (file, index) => {
                    return (_openBlock(), _createElementBlock("div", {
                      key: file.id,
                      class: "video-split-source-file"
                    }, [
                      _createElementVNode("span", _hoisted_13, _toDisplayString(index + 1), 1 /* TEXT */),
                      _createElementVNode("div", null, [
                        _createElementVNode("b", {
                          title: file.name
                        }, _toDisplayString(file.name), 9 /* TEXT, PROPS */, _hoisted_14),
                        _createElementVNode("small", null, _toDisplayString(_ctx.formatSplitDuration(file.duration)), 1 /* TEXT */)
                      ]),
                      _createVNode(_component_el_button, {
                        text: "",
                        circle: "",
                        title: "上移",
                        "aria-label": "上移",
                        disabled: _ctx.splitStudio.splitting || index === 0,
                        onClick: $event => (_ctx.moveSplitFile(index, -1))
                      }, {
                        default: _withCtx(() => [
                          _createVNode(_component_el_icon, null, {
                            default: _withCtx(() => [
                              _createVNode(_component_ArrowUp)
                            ]),
                            _: 1 /* STABLE */
                          })
                        ]),
                        _: 1 /* STABLE */
                      }, 8 /* PROPS */, ["disabled", "onClick"]),
                      _createVNode(_component_el_button, {
                        text: "",
                        circle: "",
                        title: "下移",
                        "aria-label": "下移",
                        disabled: _ctx.splitStudio.splitting || index === _ctx.splitStudio.sourceFiles.length - 1,
                        onClick: $event => (_ctx.moveSplitFile(index, 1))
                      }, {
                        default: _withCtx(() => [
                          _createVNode(_component_el_icon, null, {
                            default: _withCtx(() => [
                              _createVNode(_component_ArrowDown)
                            ]),
                            _: 1 /* STABLE */
                          })
                        ]),
                        _: 1 /* STABLE */
                      }, 8 /* PROPS */, ["disabled", "onClick"]),
                      _createVNode(_component_el_button, {
                        text: "",
                        circle: "",
                        type: "danger",
                        title: "移除视频部分",
                        "aria-label": "移除视频部分",
                        disabled: _ctx.splitStudio.splitting,
                        onClick: $event => (_ctx.removeSplitFile(index))
                      }, {
                        default: _withCtx(() => [
                          _createVNode(_component_el_icon, null, {
                            default: _withCtx(() => [
                              _createVNode(_component_Close)
                            ]),
                            _: 1 /* STABLE */
                          })
                        ]),
                        _: 1 /* STABLE */
                      }, 8 /* PROPS */, ["disabled", "onClick"])
                    ]))
                  }), 128 /* KEYED_FRAGMENT */))
                ]))
              : _createCommentVNode("v-if", true),
            (_ctx.splitStudio.error)
              ? (_openBlock(), _createElementBlock("div", _hoisted_15, [
                  _createVNode(_component_el_icon, null, {
                    default: _withCtx(() => [
                      _createVNode(_component_InfoFilled)
                    ]),
                    _: 1 /* STABLE */
                  }),
                  _createElementVNode("span", null, _toDisplayString(_ctx.splitStudio.error), 1 /* TEXT */)
                ]))
              : _createCommentVNode("v-if", true),
            (_ctx.getSplitPreview().length)
              ? (_openBlock(), _createElementBlock("div", _hoisted_16, [
                  _createElementVNode("div", _hoisted_17, [
                    _cache[9] || (_cache[9] = _createElementVNode("span", null, "分集预览", -1 /* CACHED */)),
                    _createElementVNode("small", null, _toDisplayString(_ctx.getSplitPreview().length) + " 集 · 尚未导出", 1 /* TEXT */)
                  ]),
                  _createElementVNode("div", _hoisted_18, [
                    (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.getSplitPreview(), (item) => {
                      return (_openBlock(), _createElementBlock("div", {
                        key: item.index,
                        class: "video-split-segment-row"
                      }, [
                        _createElementVNode("span", _hoisted_19, _toDisplayString(item.index), 1 /* TEXT */),
                        _createElementVNode("div", null, [
                          _createElementVNode("b", null, "第" + _toDisplayString(item.index) + "集 · " + _toDisplayString(_ctx.formatSplitDuration(item.duration)), 1 /* TEXT */),
                          _createElementVNode("small", null, _toDisplayString(_ctx.formatSplitTime(item.start)) + " → " + _toDisplayString(_ctx.formatSplitTime(item.end)) + " · " + _toDisplayString(item.noSafePause ? '无后续气口，保留片尾' : item.naturalAdjusted ? '已对齐气口' : '目标时长 / 片尾'), 1 /* TEXT */)
                        ])
                      ]))
                    }), 128 /* KEYED_FRAGMENT */))
                  ])
                ]))
              : _createCommentVNode("v-if", true),
            (!_ctx.splitStudio.segments.length)
              ? (_openBlock(true), _createElementBlock(_Fragment, { key: 6 }, _renderList(_ctx.splitStudio.warnings, (warning, index) => {
                  return (_openBlock(), _createElementBlock("div", {
                    key: 'preview-warning-' + index,
                    class: "video-split-rule-note"
                  }, _toDisplayString(warning), 1 /* TEXT */))
                }), 128 /* KEYED_FRAGMENT */))
              : _createCommentVNode("v-if", true),
            (_ctx.splitStudio.segments.length)
              ? (_openBlock(), _createElementBlock("div", _hoisted_20, [
                  _createElementVNode("div", _hoisted_21, [
                    _cache[10] || (_cache[10] = _createElementVNode("span", null, "本次结果", -1 /* CACHED */)),
                    _createElementVNode("small", null, [
                      _createTextVNode(_toDisplayString(_ctx.splitStudio.segments.length) + " 集", 1 /* TEXT */),
                      (_ctx.splitStudio.naturalAdjustments)
                        ? (_openBlock(), _createElementBlock("span", _hoisted_22, " · 自然调整 " + _toDisplayString(_ctx.splitStudio.naturalAdjustments) + " 处", 1 /* TEXT */))
                        : _createCommentVNode("v-if", true)
                    ])
                  ]),
                  _createElementVNode("div", {
                    class: "video-split-result-path",
                    title: _ctx.splitStudio.outputDirectory
                  }, [
                    _createVNode(_component_el_icon, null, {
                      default: _withCtx(() => [
                        _createVNode(_component_FolderOpened)
                      ]),
                      _: 1 /* STABLE */
                    }),
                    _createElementVNode("span", null, _toDisplayString(_ctx.splitStudio.outputDirectory), 1 /* TEXT */)
                  ], 8 /* PROPS */, _hoisted_23),
                  (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.splitStudio.warnings, (warning, index) => {
                    return (_openBlock(), _createElementBlock("div", {
                      key: 'warning-' + index,
                      class: "video-split-rule-note",
                      role: "status"
                    }, [
                      _createVNode(_component_el_icon, null, {
                        default: _withCtx(() => [
                          _createVNode(_component_InfoFilled)
                        ]),
                        _: 1 /* STABLE */
                      }),
                      _createElementVNode("span", null, _toDisplayString(warning), 1 /* TEXT */)
                    ]))
                  }), 128 /* KEYED_FRAGMENT */)),
                  _createElementVNode("div", _hoisted_24, [
                    (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.splitStudio.segments, (item) => {
                      return (_openBlock(), _createElementBlock("div", {
                        key: item.index,
                        class: "video-split-segment-row"
                      }, [
                        _createElementVNode("span", _hoisted_25, _toDisplayString(item.index), 1 /* TEXT */),
                        _createElementVNode("div", null, [
                          _createElementVNode("b", null, _toDisplayString(item.name), 1 /* TEXT */),
                          _createElementVNode("small", null, _toDisplayString(item.sourceName ? item.sourceName + ' · ' : '') + _toDisplayString(_ctx.formatSplitDuration(item.duration)) + " · " + _toDisplayString(_ctx.formatSplitTime(item.start)) + " - " + _toDisplayString(_ctx.formatSplitTime(item.end)), 1 /* TEXT */)
                        ]),
                        _createVNode(_component_el_icon, { class: "video-split-check" }, {
                          default: _withCtx(() => [
                            _createVNode(_component_CircleCheckFilled)
                          ]),
                          _: 1 /* STABLE */
                        })
                      ]))
                    }), 128 /* KEYED_FRAGMENT */))
                  ])
                ]))
              : _createCommentVNode("v-if", true)
          ]),
          _createElementVNode("section", _hoisted_26, [
            _createElementVNode("div", _hoisted_27, [
              _createElementVNode("label", null, [
                _cache[12] || (_cache[12] = _createElementVNode("span", null, "从第几集开始", -1 /* CACHED */)),
                _createVNode(_component_el_input_number, {
                  modelValue: _ctx.splitStudio.startEpisode,
                  "onUpdate:modelValue": $event => ((_ctx.splitStudio.startEpisode) = $event),
                  min: 1,
                  max: 999999,
                  precision: 0,
                  disabled: _ctx.splitStudio.splitting,
                  onChange: _ctx.changeSplitStartEpisode
                }, null, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue", "disabled", "onChange"])
              ]),
              _cache[13] || (_cache[13] = _createElementVNode("div", { class: "video-split-rule-note" }, "修改起始集数，下方规则集数同步调整；始终从视频开头切割。", -1 /* CACHED */))
            ]),
            _createElementVNode("div", _hoisted_28, [
              _cache[15] || (_cache[15] = _createElementVNode("div", { class: "video-split-section-title" }, [
                _createElementVNode("span", null, "切割规则"),
                _createElementVNode("small", null, "范围按实际集数匹配，未覆盖时采用最低时长")
              ], -1 /* CACHED */)),
              _createVNode(_component_el_button, {
                text: "",
                type: "primary",
                disabled: _ctx.splitStudio.splitting,
                onClick: _ctx.addSplitRule
              }, {
                default: _withCtx(() => [
                  _createVNode(_component_el_icon, null, {
                    default: _withCtx(() => [
                      _createVNode(_component_Plus)
                    ]),
                    _: 1 /* STABLE */
                  }),
                  _cache[14] || (_cache[14] = _createElementVNode("span", null, "增加范围", -1 /* CACHED */))
                ]),
                _: 1 /* STABLE */
              }, 8 /* PROPS */, ["disabled", "onClick"])
            ]),
            _createElementVNode("div", _hoisted_29, [
              (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.splitStudio.rules, (rule, index) => {
                return (_openBlock(), _createElementBlock("div", {
                  key: rule.id,
                  class: "video-split-rule-row"
                }, [
                  _createElementVNode("div", _hoisted_30, [
                    _cache[16] || (_cache[16] = _createElementVNode("span", null, "第", -1 /* CACHED */)),
                    _createVNode(_component_el_input_number, {
                      modelValue: rule.startEpisode,
                      "onUpdate:modelValue": $event => ((rule.startEpisode) = $event),
                      min: 1,
                      max: 999999,
                      precision: 0,
                      disabled: _ctx.splitStudio.splitting,
                      "controls-position": "right",
                      onChange: _ctx.normalizeSplitRules
                    }, null, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue", "disabled", "onChange"]),
                    _cache[17] || (_cache[17] = _createElementVNode("span", null, "集", -1 /* CACHED */)),
                    _cache[18] || (_cache[18] = _createElementVNode("span", { class: "video-split-range-separator" }, "至", -1 /* CACHED */)),
                    _createVNode(_component_el_input_number, {
                      modelValue: rule.endEpisode,
                      "onUpdate:modelValue": $event => ((rule.endEpisode) = $event),
                      min: 0,
                      max: 999999,
                      precision: 0,
                      disabled: _ctx.splitStudio.splitting,
                      "controls-position": "right",
                      onChange: _ctx.normalizeSplitRules
                    }, null, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue", "disabled", "onChange"]),
                    _createElementVNode("span", null, _toDisplayString(rule.endEpisode ? '集' : '集及以后'), 1 /* TEXT */)
                  ]),
                  _createElementVNode("div", _hoisted_31, [
                    _createVNode(_component_el_input_number, {
                      modelValue: rule.duration,
                      "onUpdate:modelValue": $event => ((rule.duration) = $event),
                      min: 1,
                      max: 86400,
                      precision: rule.unit === 'minute' ? 2 : 0,
                      step: rule.unit === 'minute' ? 1 : 5,
                      disabled: _ctx.splitStudio.splitting,
                      "controls-position": "right"
                    }, null, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue", "precision", "step", "disabled"]),
                    _createVNode(_component_el_select, {
                      modelValue: rule.unit,
                      "onUpdate:modelValue": $event => ((rule.unit) = $event),
                      disabled: _ctx.splitStudio.splitting,
                      "aria-label": "时长单位"
                    }, {
                      default: _withCtx(() => [
                        _createVNode(_component_el_option, {
                          label: "分钟",
                          value: "minute"
                        }),
                        _createVNode(_component_el_option, {
                          label: "秒",
                          value: "second"
                        })
                      ]),
                      _: 1 /* STABLE */
                    }, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue", "disabled"])
                  ]),
                  _createVNode(_component_el_button, {
                    text: "",
                    circle: "",
                    type: "danger",
                    title: "删除此范围",
                    "aria-label": "删除此范围",
                    disabled: _ctx.splitStudio.splitting || _ctx.splitStudio.rules.length <= 1,
                    onClick: $event => (_ctx.removeSplitRule(index))
                  }, {
                    default: _withCtx(() => [
                      _createVNode(_component_el_icon, null, {
                        default: _withCtx(() => [
                          _createVNode(_component_Delete)
                        ]),
                        _: 1 /* STABLE */
                      })
                    ]),
                    _: 1 /* STABLE */
                  }, 8 /* PROPS */, ["disabled", "onClick"])
                ]))
              }), 128 /* KEYED_FRAGMENT */))
            ]),
            _createElementVNode("div", _hoisted_32, [
              _createElementVNode("label", null, [
                _cache[20] || (_cache[20] = _createElementVNode("span", null, "最低时长", -1 /* CACHED */)),
                _createElementVNode("div", _hoisted_33, [
                  _createVNode(_component_el_input_number, {
                    modelValue: _ctx.splitStudio.minimumSeconds,
                    "onUpdate:modelValue": $event => ((_ctx.splitStudio.minimumSeconds) = $event),
                    min: 1,
                    max: 86400,
                    precision: 0,
                    step: 5,
                    disabled: _ctx.splitStudio.splitting,
                    "controls-position": "right"
                  }, null, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue", "disabled"]),
                  _cache[19] || (_cache[19] = _createElementVNode("em", null, "秒", -1 /* CACHED */))
                ])
              ])
            ]),
            _createElementVNode("div", _hoisted_34, [
              _createVNode(_component_el_icon, null, {
                default: _withCtx(() => [
                  _createVNode(_component_InfoFilled)
                ]),
                _: 1 /* STABLE */
              }),
              _cache[21] || (_cache[21] = _createElementVNode("span", null, "所有视频按列表顺序连成完整内容，再统一分集。一集可以跨过多个原文件，达到目标时长后等待气口；全程保留原始码流，不重新编码。", -1 /* CACHED */))
            ]),
            _createElementVNode("div", _hoisted_35, [
              _cache[24] || (_cache[24] = _createElementVNode("div", { class: "video-split-natural-copy" }, [
                _createElementVNode("b", null, "无损直切 · 人声气口优先"),
                _createElementVNode("small", null, "保留原视频与原音频码流，切点顺延到气口内的原片关键帧。没有安全交点时保留整段；关闭气口优先后仅按关键帧切割，始终不重新编码。")
              ], -1 /* CACHED */)),
              _createElementVNode("div", _hoisted_36, [
                _createVNode(_component_el_switch, {
                  modelValue: _ctx.splitStudio.naturalCut,
                  "onUpdate:modelValue": $event => ((_ctx.splitStudio.naturalCut) = $event),
                  disabled: _ctx.splitStudio.splitting,
                  onChange: _ctx.saveSplitSettings
                }, null, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue", "disabled", "onChange"]),
                _cache[22] || (_cache[22] = _createElementVNode("span", null, "优先顺延", -1 /* CACHED */)),
                _createVNode(_component_el_input_number, {
                  modelValue: _ctx.splitStudio.naturalWindowSeconds,
                  "onUpdate:modelValue": $event => ((_ctx.splitStudio.naturalWindowSeconds) = $event),
                  min: 0,
                  max: 120,
                  precision: 0,
                  step: 1,
                  disabled: _ctx.splitStudio.splitting || !_ctx.splitStudio.naturalCut,
                  "controls-position": "right",
                  onChange: _ctx.saveSplitSettings
                }, null, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue", "disabled", "onChange"]),
                _cache[23] || (_cache[23] = _createElementVNode("em", null, "秒", -1 /* CACHED */))
              ])
            ]),
            _cache[31] || (_cache[31] = _createElementVNode("div", { class: "video-split-section-title video-split-output-title" }, [
              _createElementVNode("span", null, "输出设置"),
              _createElementVNode("small", null, "文件会直接写入本地文件夹")
            ], -1 /* CACHED */)),
            _createElementVNode("label", _hoisted_37, [
              _cache[25] || (_cache[25] = _createElementVNode("span", null, "文件名前缀", -1 /* CACHED */)),
              _createVNode(_component_el_input, {
                modelValue: _ctx.splitStudio.prefix,
                "onUpdate:modelValue": $event => ((_ctx.splitStudio.prefix) = $event),
                maxlength: "80",
                clearable: "",
                disabled: _ctx.splitStudio.splitting,
                placeholder: "例如：噩梦苏醒"
              }, null, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue", "disabled"])
            ]),
            _createElementVNode("div", _hoisted_38, [
              _cache[26] || (_cache[26] = _createElementVNode("span", null, "首集文件名", -1 /* CACHED */)),
              _createElementVNode("b", null, _toDisplayString(_ctx.splitStudio.prefix || '视频') + "-第" + _toDisplayString(_ctx.splitStudio.startEpisode || 1) + "集.mp4", 1 /* TEXT */)
            ]),
            _createElementVNode("div", _hoisted_39, [
              _createElementVNode("div", null, [
                _cache[27] || (_cache[27] = _createElementVNode("span", null, "输出文件夹", -1 /* CACHED */)),
                _createElementVNode("small", null, _toDisplayString(_ctx.splitStudio.outputDirectory || '尚未选择'), 1 /* TEXT */)
              ]),
              _createVNode(_component_el_button, {
                plain: "",
                disabled: _ctx.splitStudio.splitting,
                onClick: _ctx.chooseSplitOutput
              }, {
                default: _withCtx(() => [
                  _createVNode(_component_el_icon, null, {
                    default: _withCtx(() => [
                      _createVNode(_component_FolderOpened)
                    ]),
                    _: 1 /* STABLE */
                  }),
                  _cache[28] || (_cache[28] = _createElementVNode("span", null, "选择文件夹", -1 /* CACHED */))
                ]),
                _: 1 /* STABLE */
              }, 8 /* PROPS */, ["disabled", "onClick"])
            ]),
            _createElementVNode("footer", _hoisted_40, [
              _createElementVNode("div", null, [
                _createElementVNode("span", null, [
                  _cache[29] || (_cache[29] = _createElementVNode("i", null, null, -1 /* CACHED */)),
                  _createTextVNode(_toDisplayString(_ctx.splitStudio.splitting ? _ctx.splitStudio.phase : '本机处理 · 原始码流无损直切'), 1 /* TEXT */)
                ]),
                _createElementVNode("small", null, _toDisplayString(_ctx.splitStudio.sourceFiles.length ? '原视频保留，同名输出不会覆盖' : '请选择视频后开始'), 1 /* TEXT */)
              ]),
              _createVNode(_component_el_button, {
                type: "primary",
                size: "large",
                loading: _ctx.splitStudio.splitting,
                disabled: !_ctx.splitStudio.sourceFiles.length || !_ctx.splitStudio.outputDirectory || _ctx.splitStudio.probing,
                onClick: _ctx.startVideoSplit
              }, {
                default: _withCtx(() => [
                  _createVNode(_component_el_icon, null, {
                    default: _withCtx(() => [
                      _createVNode(_component_Scissor)
                    ]),
                    _: 1 /* STABLE */
                  }),
                  _cache[30] || (_cache[30] = _createElementVNode("span", null, "开始切割", -1 /* CACHED */))
                ]),
                _: 1 /* STABLE */
              }, 8 /* PROPS */, ["loading", "disabled", "onClick"])
            ])
          ])
        ])
      ]))
    : _createCommentVNode("v-if", true)
}