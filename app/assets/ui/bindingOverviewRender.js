// Compiled from the authorized element binding overview template.
export const render=(function(Vue){
const { createCommentVNode: _createCommentVNode, openBlock: _openBlock, createElementBlock: _createElementBlock, toDisplayString: _toDisplayString, createElementVNode: _createElementVNode, resolveComponent: _resolveComponent, createVNode: _createVNode, withCtx: _withCtx, createTextVNode: _createTextVNode, renderList: _renderList, Fragment: _Fragment, normalizeClass: _normalizeClass, createBlock: _createBlock, withModifiers: _withModifiers, vShow: _vShow, withDirectives: _withDirectives, normalizeStyle: _normalizeStyle, resolveDirective: _resolveDirective } = Vue

const _hoisted_1 = {
  key: 0,
  class: "empty-state",
  role: "status"
}
const _hoisted_2 = {
  key: 1,
  class: "binding-overview-shell"
}
const _hoisted_3 = { class: "binding-overview-head" }
const _hoisted_4 = { class: "binding-overview-summary" }
const _hoisted_5 = { class: "is-ready" }
const _hoisted_6 = {
  key: 0,
  class: "is-danger"
}
const _hoisted_7 = {
  key: 1,
  class: "is-warning"
}
const _hoisted_8 = { class: "binding-overview-filterbar" }
const _hoisted_9 = { class: "binding-overview-material-filter" }
const _hoisted_10 = { class: "binding-overview-material-option" }
const _hoisted_11 = { class: "binding-overview-material-option-name" }
const _hoisted_12 = ["src"]
const _hoisted_13 = { class: "binding-overview-actionsbar" }
const _hoisted_14 = { key: 0 }
const _hoisted_15 = { key: 1 }
const _hoisted_16 = {
  key: 0,
  class: "binding-overview-empty"
}
const _hoisted_17 = {
  key: 1,
  class: "binding-overview-grid"
}
const _hoisted_18 = ["data-binding-overview-shot-no"]
const _hoisted_19 = { class: "binding-overview-shot" }
const _hoisted_20 = { class: "binding-overview-shot-head" }
const _hoisted_21 = ["title"]
const _hoisted_22 = ["aria-label", "title"]
const _hoisted_23 = { class: "binding-overview-description" }
const _hoisted_24 = { class: "binding-overview-description-label" }
const _hoisted_25 = {
  key: 0,
  class: "binding-overview-description-empty"
}
const _hoisted_26 = { class: "binding-overview-assets" }
const _hoisted_27 = ["title", "onClick"]
const _hoisted_28 = ["src"]
const _hoisted_29 = {
  key: 1,
  class: "binding-overview-asset-placeholder"
}
const _hoisted_30 = { class: "binding-overview-asset-copy" }
const _hoisted_31 = { class: "binding-overview-asset-actions" }
const _hoisted_32 = ["disabled", "title", "onClick"]
const _hoisted_33 = ["disabled", "title", "onClick"]
const _hoisted_34 = {
  key: 0,
  class: "binding-overview-unbound"
}
const _hoisted_35 = { class: "binding-overview-audios" }
const _hoisted_36 = { class: "binding-overview-audios-label" }
const _hoisted_37 = {
  key: 0,
  class: "binding-overview-audios-empty"
}
const _hoisted_38 = ["src"]
const _hoisted_39 = ["disabled", "title", "onClick"]
const _hoisted_40 = { class: "binding-overview-actions" }
const _hoisted_41 = { key: 0 }
const _hoisted_42 = { key: 1 }
const _hoisted_43 = { class: "shot-audio-pop" }
const _hoisted_44 = { class: "add-tag-header" }
const _hoisted_45 = { class: "shot-audio-options" }
const _hoisted_46 = ["onClick"]
const _hoisted_47 = { class: "shot-audio-option-icon" }
const _hoisted_48 = {
  key: 0,
  class: "muted"
}
const _hoisted_49 = { class: "add-tag-pop binding-overview-add-pop" }
const _hoisted_50 = { class: "binding-overview-add-title" }
const _hoisted_51 = { key: 0 }
const _hoisted_52 = { key: 1 }
const _hoisted_53 = { key: 2 }
const _hoisted_54 = { class: "add-tag-header" }
const _hoisted_55 = { class: "add-tag-cats" }
const _hoisted_56 = { class: "add-tag-cat-label" }
const _hoisted_57 = ["onClick"]
const _hoisted_58 = {
  key: 0,
  class: "muted"
}

return function render(_ctx, _cache) {
  const _component_Search = _resolveComponent("Search")
  const _component_el_icon = _resolveComponent("el-icon")
  const _component_el_input = _resolveComponent("el-input")
  const _component_el_radio_button = _resolveComponent("el-radio-button")
  const _component_el_radio_group = _resolveComponent("el-radio-group")
  const _component_el_option = _resolveComponent("el-option")
  const _component_el_select = _resolveComponent("el-select")
  const _component_MagicStick = _resolveComponent("MagicStick")
  const _component_el_button = _resolveComponent("el-button")
  const _component_Film = _resolveComponent("Film")
  const _component_el_tag = _resolveComponent("el-tag")
  const _component_Picture = _resolveComponent("Picture")
  const _component_WarningFilled = _resolveComponent("WarningFilled")
  const _component_EditPen = _resolveComponent("EditPen")
  const _component_Close = _resolveComponent("Close")
  const _component_Microphone = _resolveComponent("Microphone")
  const _component_Check = _resolveComponent("Check")
  const _component_el_popover = _resolveComponent("el-popover")
  const _component_Plus = _resolveComponent("Plus")
  const _component_Aim = _resolveComponent("Aim")
  const _component_RefreshRight = _resolveComponent("RefreshRight")
  const _component_VideoPlay = _resolveComponent("VideoPlay")
  const _component_el_dialog = _resolveComponent("el-dialog")
  const _directive_viewport_render = _resolveDirective("viewport-render")

  return (_openBlock(), _createElementBlock(_Fragment, null, [
    _createCommentVNode(" 本集绑定总览：把分镜正文和真实元素绑定并排展示，便于快速人工复核。 "),
    _createVNode(_component_el_dialog, {
      modelValue: _ctx.bindingOverviewDialog.visible,
      "onUpdate:modelValue": $event => ((_ctx.bindingOverviewDialog.visible) = $event),
      title: '元素绑定总览 · 第 ' + _ctx.sbEpisodeId + ' 集',
      width: "min(1240px, calc(100vw - 48px))",
      "destroy-on-close": "",
      class: "storyboard-binding-overview-dialog",
      "append-to-body": "",
      onOpened: _ctx.scrollBindingOverviewToAnchor,
      onClosed: _ctx.finished
    }, {
      footer: _withCtx(() => [
        _createVNode(_component_el_button, { onClick: _ctx.closeBindingOverview }, {
          default: _withCtx(() => [...(_cache[14] || (_cache[14] = [
            _createTextVNode("关闭", -1 /* CACHED */)
          ]))]),
          _: 1 /* STABLE */
        }, 8 /* PROPS */, ["onClick"])
      ]),
      default: _withCtx(() => [
        (!_ctx.bindingOverviewReady)
          ? (_openBlock(), _createElementBlock("div", _hoisted_1, "正在核对本集素材绑定，请稍候…"))
          : (_openBlock(), _createElementBlock("div", _hoisted_2, [
              _createElementVNode("header", _hoisted_3, [
                _createElementVNode("div", _hoisted_4, [
                  _createElementVNode("strong", null, "本集 " + _toDisplayString(_ctx.bindingOverviewSummary.total) + " 个镜头", 1 /* TEXT */),
                  _createElementVNode("span", _hoisted_5, "素材齐全 " + _toDisplayString(_ctx.bindingOverviewSummary.ready), 1 /* TEXT */),
                  (_ctx.bindingOverviewSummary.unbound)
                    ? (_openBlock(), _createElementBlock("span", _hoisted_6, "未绑定 " + _toDisplayString(_ctx.bindingOverviewSummary.unbound), 1 /* TEXT */))
                    : _createCommentVNode("v-if", true),
                  (_ctx.bindingOverviewSummary.missing)
                    ? (_openBlock(), _createElementBlock("span", _hoisted_7, "有缺图 " + _toDisplayString(_ctx.bindingOverviewSummary.missing), 1 /* TEXT */))
                    : _createCommentVNode("v-if", true)
                ]),
                _createVNode(_component_el_input, {
                  modelValue: _ctx.bindingOverviewDialog.query,
                  "onUpdate:modelValue": $event => ((_ctx.bindingOverviewDialog.query) = $event),
                  clearable: "",
                  size: "small",
                  placeholder: "搜索镜号、分镜内容或元素名",
                  "aria-label": "搜索元素绑定"
                }, {
                  prefix: _withCtx(() => [
                    _createVNode(_component_el_icon, null, {
                      default: _withCtx(() => [
                        _createVNode(_component_Search)
                      ]),
                      _: 1 /* STABLE */
                    })
                  ]),
                  _: 1 /* STABLE */
                }, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue"])
              ]),
              _createElementVNode("div", _hoisted_8, [
                _createVNode(_component_el_radio_group, {
                  modelValue: _ctx.bindingOverviewDialog.filter,
                  "onUpdate:modelValue": $event => ((_ctx.bindingOverviewDialog.filter) = $event),
                  size: "small",
                  "aria-label": "元素绑定筛选"
                }, {
                  default: _withCtx(() => [
                    _createVNode(_component_el_radio_button, {
                      label: "all",
                      "data-binding-filter": "all"
                    }, {
                      default: _withCtx(() => [
                        _createTextVNode("全部 " + _toDisplayString(_ctx.bindingOverviewSummary.total), 1 /* TEXT */)
                      ]),
                      _: 1 /* STABLE */
                    }),
                    _createVNode(_component_el_radio_button, {
                      label: "issues",
                      "data-binding-filter": "issues"
                    }, {
                      default: _withCtx(() => [
                        _createTextVNode("待检查 " + _toDisplayString(_ctx.bindingOverviewSummary.issues), 1 /* TEXT */)
                      ]),
                      _: 1 /* STABLE */
                    }),
                    _createVNode(_component_el_radio_button, {
                      label: "unbound",
                      "data-binding-filter": "unbound"
                    }, {
                      default: _withCtx(() => [
                        _createTextVNode("未绑定 " + _toDisplayString(_ctx.bindingOverviewSummary.unbound), 1 /* TEXT */)
                      ]),
                      _: 1 /* STABLE */
                    }),
                    _createVNode(_component_el_radio_button, {
                      label: "missing",
                      "data-binding-filter": "missing"
                    }, {
                      default: _withCtx(() => [
                        _createTextVNode("有缺图 " + _toDisplayString(_ctx.bindingOverviewSummary.missing), 1 /* TEXT */)
                      ]),
                      _: 1 /* STABLE */
                    }),
                    _createVNode(_component_el_radio_button, {
                      label: "ready",
                      "data-binding-filter": "ready"
                    }, {
                      default: _withCtx(() => [
                        _createTextVNode("素材齐全 " + _toDisplayString(_ctx.bindingOverviewSummary.ready), 1 /* TEXT */)
                      ]),
                      _: 1 /* STABLE */
                    })
                  ]),
                  _: 1 /* STABLE */
                }, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue"]),
                _createElementVNode("div", _hoisted_9, [
                  _cache[0] || (_cache[0] = _createElementVNode("span", null, "按素材查镜头", -1 /* CACHED */)),
                  _createVNode(_component_el_select, {
                    modelValue: _ctx.bindingOverviewDialog.materialKeys,
                    "onUpdate:modelValue": $event => ((_ctx.bindingOverviewDialog.materialKeys) = $event),
                    class: "binding-overview-material-select",
                    multiple: "",
                    "collapse-tags": "",
                    "collapse-tags-tooltip": "",
                    filterable: "",
                    clearable: "",
                    size: "small",
                    placeholder: "选择素材",
                    "aria-label": "选择素材反查分镜"
                  }, {
                    default: _withCtx(() => [
                      (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.bindingOverviewMaterials, (material) => {
                        return (_openBlock(), _createBlock(_component_el_option, {
                          key: 'material-filter:' + material.key,
                          label: material.displayName,
                          value: material.key
                        }, {
                          default: _withCtx(() => [
                            _createElementVNode("span", _hoisted_10, [
                              _createElementVNode("span", _hoisted_11, [
                                (material.hasImage && material.url)
                                  ? (_openBlock(), _createElementBlock("img", {
                                      key: 0,
                                      src: material.url,
                                      alt: "",
                                      loading: "lazy",
                                      decoding: "async"
                                    }, null, 8 /* PROPS */, _hoisted_12))
                                  : (_openBlock(), _createElementBlock("i", {
                                      key: 1,
                                      class: _normalizeClass(["cat-dot", material.cat])
                                    }, null, 2 /* CLASS */)),
                                _createElementVNode("span", null, _toDisplayString(material.displayName), 1 /* TEXT */)
                              ]),
                              _createElementVNode("small", null, _toDisplayString(_ctx.catLabel[material.cat] || material.cat) + " · " + _toDisplayString(material.shotCount) + " 个分镜", 1 /* TEXT */)
                            ])
                          ]),
                          _: 2 /* DYNAMIC */
                        }, 1032 /* PROPS, DYNAMIC_SLOTS */, ["label", "value"]))
                      }), 128 /* KEYED_FRAGMENT */))
                    ]),
                    _: 1 /* STABLE */
                  }, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue"]),
                  _cache[1] || (_cache[1] = _createElementVNode("span", null, "素材数 ≥", -1 /* CACHED */)),
                  _createVNode(_component_el_input, {
                    modelValue: _ctx.bindingOverviewDialog.materialMin,
                    "onUpdate:modelValue": $event => ((_ctx.bindingOverviewDialog.materialMin) = $event),
                    modelModifiers: { number: true },
                    type: "number",
                    min: "0",
                    step: "1",
                    size: "small",
                    clearable: "",
                    placeholder: "不限",
                    "aria-label": "最少素材数量"
                  }, null, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue"]),
                  _createElementVNode("small", null, _toDisplayString(_ctx.bindingOverviewMaterialSummary), 1 /* TEXT */)
                ]),
                _cache[2] || (_cache[2] = _createElementVNode("span", { class: "binding-overview-filter-hint" }, "自动与手动绑定均按镜头卡片当前结果显示；可多选素材，结果按任一素材匹配", -1 /* CACHED */))
              ]),
              _createElementVNode("div", _hoisted_13, [
                _cache[3] || (_cache[3] = _createElementVNode("span", null, "先补齐绑定，再批量提交视频；已出片、已提交和生成中的镜头会自动跳过。", -1 /* CACHED */)),
                _createElementVNode("div", null, [
                  _createVNode(_component_el_button, {
                    size: "small",
                    loading: _ctx.aiBinding.running && _ctx.aiBinding.scope === 'all',
                    disabled: _ctx.aiBinding.running || !_ctx.bindingOverviewSummary.issues,
                    onClick: $event => (_ctx.runAiElementBinding({ scope: 'all' })),
                    title: "让 AI 重新判断本集全部分镜的人物、场景、道具和特效绑定"
                  }, {
                    default: _withCtx(() => [
                      _createVNode(_component_el_icon, null, {
                        default: _withCtx(() => [
                          _createVNode(_component_MagicStick)
                        ]),
                        _: 1 /* STABLE */
                      }),
                      _createElementVNode("span", null, "AI补全/修正 " + _toDisplayString(_ctx.bindingOverviewSummary.issues), 1 /* TEXT */)
                    ]),
                    _: 1 /* STABLE */
                  }, 8 /* PROPS */, ["loading", "disabled", "onClick"]),
                  _createVNode(_component_el_button, {
                    size: "small",
                    type: "primary",
                    plain: "",
                    loading: _ctx.batchVideoRunning,
                    disabled: _ctx.batchVideoRunning || !_ctx.bindingOverviewMissingVideoCount,
                    onClick: _ctx.bindingOverviewGenerateMissingVideos,
                    title: "未选择筛选条件时提交本集未出片镜头；选择素材后只提交当前匹配结果"
                  }, {
                    default: _withCtx(() => [
                      _createVNode(_component_el_icon, null, {
                        default: _withCtx(() => [
                          _createVNode(_component_Film)
                        ]),
                        _: 1 /* STABLE */
                      }),
                      (_ctx.bindingOverviewHasScope)
                        ? (_openBlock(), _createElementBlock("span", _hoisted_14, "生成当前筛选视频 " + _toDisplayString(_ctx.bindingOverviewMissingVideoCount), 1 /* TEXT */))
                        : (_openBlock(), _createElementBlock("span", _hoisted_15, "生成未出片视频 " + _toDisplayString(_ctx.videoOverviewMissingCount), 1 /* TEXT */))
                    ]),
                    _: 1 /* STABLE */
                  }, 8 /* PROPS */, ["loading", "disabled", "onClick"])
                ])
              ]),
              (!_ctx.bindingOverviewFilteredEntries.length)
                ? (_openBlock(), _createElementBlock("div", _hoisted_16, [
                    _createVNode(_component_el_icon, null, {
                      default: _withCtx(() => [
                        _createVNode(_component_Search)
                      ]),
                      _: 1 /* STABLE */
                    }),
                    _cache[4] || (_cache[4] = _createElementVNode("strong", null, "没有匹配的分镜", -1 /* CACHED */)),
                    _cache[5] || (_cache[5] = _createElementVNode("span", null, "更换筛选条件或清空搜索词。", -1 /* CACHED */))
                  ]))
                : (_openBlock(), _createElementBlock("div", _hoisted_17, [
                    (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.bindingOverviewFilteredEntries, (entry, position) => {
                      return _withDirectives((_openBlock(), _createElementBlock("article", {
                        key: 'binding-overview:' + _ctx.sbEpisodeId + ':' + entry.shot.no,
                        class: _normalizeClass(['binding-overview-item', 'is-' + entry.status, { 'is-open-anchor': String(_ctx.bindingOverviewDialog.anchorShotNo) === String(entry.shot.no) }]),
                        "data-binding-overview-shot-no": String(entry.shot.no),
                        style: _normalizeStyle(_ctx.bindingOverviewCardWindow.style(entry.shot, position))
                      }, [
                        (_ctx.bindingOverviewCardWindow.active(entry.shot, position))
                          ? (_openBlock(), _createElementBlock(_Fragment, { key: 0 }, [
                              _createElementVNode("div", _hoisted_19, [
                                _createElementVNode("div", _hoisted_20, [
                                  _createElementVNode("b", null, "镜头 " + _toDisplayString(entry.shot.no), 1 /* TEXT */),
                                  _createElementVNode("span", {
                                    title: entry.shot.title || ('镜头 ' + entry.shot.no)
                                  }, _toDisplayString(entry.shot.title || '未命名镜头'), 9 /* TEXT, PROPS */, _hoisted_21),
                                  _createVNode(_component_el_tag, {
                                    size: "small",
                                    effect: "plain",
                                    type: entry.status === 'ready' ? 'success' : (entry.status === 'missing' ? 'warning' : 'danger')
                                  }, {
                                    default: _withCtx(() => [
                                      _createTextVNode(_toDisplayString(_ctx.bindingOverviewStatusLabel(entry)), 1 /* TEXT */)
                                    ]),
                                    _: 2 /* DYNAMIC */
                                  }, 1032 /* PROPS, DYNAMIC_SLOTS */, ["type"])
                                ]),
                                _createElementVNode("p", {
                                  class: "binding-overview-shot-body",
                                  tabindex: "0",
                                  "aria-label": '镜头 ' + entry.shot.no + ' 完整分镜描述',
                                  title: entry.shot.body || '本镜暂无分镜正文'
                                }, _toDisplayString(entry.shot.body || '本镜暂无分镜正文'), 9 /* TEXT, PROPS */, _hoisted_22),
                                _createElementVNode("div", _hoisted_23, [
                                  (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(entry.descriptionFields, (field) => {
                                    return (_openBlock(), _createElementBlock("div", {
                                      key: field.key,
                                      class: "binding-overview-description-row"
                                    }, [
                                      _createElementVNode("span", _hoisted_24, [
                                        _createElementVNode("i", {
                                          class: _normalizeClass(["cat-dot", field.key])
                                        }, null, 2 /* CLASS */),
                                        _createTextVNode(_toDisplayString(field.label), 1 /* TEXT */)
                                      ]),
                                      _createElementVNode("p", null, _toDisplayString(field.value), 1 /* TEXT */)
                                    ]))
                                  }), 128 /* KEYED_FRAGMENT */)),
                                  (!entry.descriptionFields.length)
                                    ? (_openBlock(), _createElementBlock("span", _hoisted_25, "分镜描述词中暂未识别出场景、人物或道具字段"))
                                    : _createCommentVNode("v-if", true)
                                ])
                              ]),
                              _createElementVNode("div", _hoisted_26, [
                                (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(entry.tags, (tag) => {
                                  return (_openBlock(), _createElementBlock("div", {
                                    key: entry.shot.no + ':' + tag.cat + ':' + tag.name,
                                    class: _normalizeClass(['binding-overview-asset', { 'is-missing': !tag.hasImage }])
                                  }, [
                                    _createElementVNode("button", {
                                      type: "button",
                                      class: "binding-overview-asset-main",
                                      title: tag.hasImage ? '查看 ' + (tag.displayName || tag.name) + ' 大图' : (tag.displayName || tag.name) + ' 尚未出图，点击定位元素',
                                      onClick: $event => (_ctx.inspectBindingOverviewTag(tag))
                                    }, [
                                      (tag.hasImage)
                                        ? (_openBlock(), _createElementBlock("img", {
                                            key: 0,
                                            src: tag.url,
                                            alt: "",
                                            loading: "lazy",
                                            decoding: "async"
                                          }, null, 8 /* PROPS */, _hoisted_28))
                                        : (_openBlock(), _createElementBlock("span", _hoisted_29, [
                                            _createVNode(_component_el_icon, null, {
                                              default: _withCtx(() => [
                                                _createVNode(_component_Picture)
                                              ]),
                                              _: 1 /* STABLE */
                                            })
                                          ])),
                                      _createElementVNode("span", _hoisted_30, [
                                        _createElementVNode("b", null, _toDisplayString(tag.displayName || tag.name), 1 /* TEXT */),
                                        _createElementVNode("small", null, [
                                          _createElementVNode("i", {
                                            class: _normalizeClass(["cat-dot", tag.cat])
                                          }, null, 2 /* CLASS */),
                                          _createTextVNode(_toDisplayString(_ctx.catLabel[tag.cat] || tag.cat) + " · " + _toDisplayString(_ctx.bindingOverviewSourceLabel(tag)), 1 /* TEXT */)
                                        ])
                                      ]),
                                      (!tag.hasImage)
                                        ? (_openBlock(), _createBlock(_component_el_icon, {
                                            key: 2,
                                            class: "binding-overview-asset-alert"
                                          }, {
                                            default: _withCtx(() => [
                                              _createVNode(_component_WarningFilled)
                                            ]),
                                            _: 1 /* STABLE */
                                          }))
                                        : _createCommentVNode("v-if", true)
                                    ], 8 /* PROPS */, _hoisted_27),
                                    _createElementVNode("span", _hoisted_31, [
                                      _createElementVNode("button", {
                                        type: "button",
                                        class: "binding-overview-asset-action",
                                        disabled: _ctx.isShotLocked(entry.shot),
                                        title: _ctx.isShotLocked(entry.shot) ? '镜头已锁定，请先解锁' : '替换此素材',
                                        onClick: _withModifiers($event => (_ctx.openBindingOverviewPicker(entry, tag)), ["stop"])
                                      }, [
                                        _createVNode(_component_el_icon, null, {
                                          default: _withCtx(() => [
                                            _createVNode(_component_EditPen)
                                          ]),
                                          _: 1 /* STABLE */
                                        })
                                      ], 8 /* PROPS */, _hoisted_32),
                                      _createElementVNode("button", {
                                        type: "button",
                                        class: "binding-overview-asset-action is-danger",
                                        disabled: _ctx.isShotLocked(entry.shot),
                                        title: _ctx.isShotLocked(entry.shot) ? '镜头已锁定，请先解锁' : '从本镜删除此素材',
                                        onClick: _withModifiers($event => (_ctx.removeBindingOverviewTag(entry, tag)), ["stop"])
                                      }, [
                                        _createVNode(_component_el_icon, null, {
                                          default: _withCtx(() => [
                                            _createVNode(_component_Close)
                                          ]),
                                          _: 1 /* STABLE */
                                        })
                                      ], 8 /* PROPS */, _hoisted_33)
                                    ])
                                  ], 2 /* CLASS */))
                                }), 128 /* KEYED_FRAGMENT */)),
                                (!entry.tags.length)
                                  ? (_openBlock(), _createElementBlock("div", _hoisted_34, [
                                      _createVNode(_component_el_icon, null, {
                                        default: _withCtx(() => [
                                          _createVNode(_component_WarningFilled)
                                        ]),
                                        _: 1 /* STABLE */
                                      }),
                                      _cache[6] || (_cache[6] = _createElementVNode("span", null, [
                                        _createElementVNode("b", null, "本镜未绑定任何元素"),
                                        _createElementVNode("small", null, "可以在下方直接添加素材，或先让 AI 复核。")
                                      ], -1 /* CACHED */))
                                    ]))
                                  : _createCommentVNode("v-if", true)
                              ]),
                              _createElementVNode("div", _hoisted_35, [
                                _createElementVNode("span", _hoisted_36, [
                                  _createVNode(_component_el_icon, null, {
                                    default: _withCtx(() => [
                                      _createVNode(_component_Microphone)
                                    ]),
                                    _: 1 /* STABLE */
                                  }),
                                  _cache[7] || (_cache[7] = _createTextVNode("人物音频", -1 /* CACHED */))
                                ]),
                                (!entry.audios.length)
                                  ? (_openBlock(), _createElementBlock("span", _hoisted_37, "未绑定"))
                                  : _createCommentVNode("v-if", true),
                                (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(entry.audios, (audio) => {
                                  return (_openBlock(), _createElementBlock("span", {
                                    key: 'overview-audio:' + entry.shot.no + ':' + audio.name,
                                    class: "binding-overview-audio-chip"
                                  }, [
                                    _createElementVNode("span", null, _toDisplayString(audio.displayName || audio.name), 1 /* TEXT */),
                                    _createElementVNode("audio", {
                                      src: audio.url,
                                      controls: "",
                                      preload: "none"
                                    }, null, 8 /* PROPS */, _hoisted_38),
                                    _createElementVNode("button", {
                                      type: "button",
                                      class: "binding-overview-audio-remove",
                                      disabled: _ctx.isShotLocked(entry.shot),
                                      title: _ctx.isShotLocked(entry.shot) ? '镜头已锁定，请先解锁' : '移除本镜人物音频',
                                      onClick: $event => (!_ctx.isShotLocked(entry.shot) && _ctx.removeShotAudioTag(entry.shot.no, audio.name))
                                    }, [
                                      _createVNode(_component_el_icon, null, {
                                        default: _withCtx(() => [
                                          _createVNode(_component_Close)
                                        ]),
                                        _: 1 /* STABLE */
                                      })
                                    ], 8 /* PROPS */, _hoisted_39)
                                  ]))
                                }), 128 /* KEYED_FRAGMENT */))
                              ]),
                              _createElementVNode("footer", _hoisted_40, [
                                (entry.tags.length)
                                  ? (_openBlock(), _createElementBlock("span", _hoisted_41, [
                                      _createTextVNode(_toDisplayString(entry.materialCount) + " 项素材 · 自动 " + _toDisplayString(entry.automaticCount), 1 /* TEXT */),
                                      (entry.aiCount)
                                        ? (_openBlock(), _createElementBlock(_Fragment, { key: 0 }, [
                                            _createTextVNode(" · AI " + _toDisplayString(entry.aiCount), 1 /* TEXT */)
                                          ], 64 /* STABLE_FRAGMENT */))
                                        : _createCommentVNode("v-if", true),
                                      (entry.manualCount)
                                        ? (_openBlock(), _createElementBlock(_Fragment, { key: 1 }, [
                                            _createTextVNode(" · 手动 " + _toDisplayString(entry.manualCount), 1 /* TEXT */)
                                          ], 64 /* STABLE_FRAGMENT */))
                                        : _createCommentVNode("v-if", true)
                                    ]))
                                  : (_openBlock(), _createElementBlock("span", _hoisted_42, "需要检查人物、场景、道具或特效")),
                                _createVNode(_component_el_popover, {
                                  visible: _ctx.isBindingOverviewAudioPickerVisible(entry),
                                  "onUpdate:visible": $event => (_ctx.setBindingOverviewAudioPickerVisible(entry, $event)),
                                  placement: "top-end",
                                  "fallback-placements": ['bottom-end','left','right'],
                                  width: 320,
                                  trigger: "click",
                                  persistent: false,
                                  "popper-class": "shot-picker-popper shot-audio-popper",
                                  onShow: $event => (_ctx.openBindingOverviewAudioPicker(entry))
                                }, {
                                  reference: _withCtx(() => [
                                    _createVNode(_component_el_button, {
                                      size: "small",
                                      plain: "",
                                      disabled: _ctx.isShotLocked(entry.shot),
                                      title: "添加人物音频"
                                    }, {
                                      default: _withCtx(() => [
                                        _createVNode(_component_el_icon, null, {
                                          default: _withCtx(() => [
                                            _createVNode(_component_Microphone)
                                          ]),
                                          _: 1 /* STABLE */
                                        }),
                                        _cache[8] || (_cache[8] = _createElementVNode("span", null, "人物音频", -1 /* CACHED */))
                                      ]),
                                      _: 1 /* STABLE */
                                    }, 8 /* PROPS */, ["disabled"])
                                  ]),
                                  default: _withCtx(() => [
                                    _createElementVNode("div", _hoisted_43, [
                                      _createElementVNode("div", _hoisted_44, [
                                        _createVNode(_component_el_input, {
                                          modelValue: _ctx.addTagPanel.audioSearchQuery,
                                          "onUpdate:modelValue": $event => ((_ctx.addTagPanel.audioSearchQuery) = $event),
                                          size: "small",
                                          placeholder: "搜索人物音频",
                                          clearable: ""
                                        }, {
                                          prefix: _withCtx(() => [
                                            _createVNode(_component_el_icon, null, {
                                              default: _withCtx(() => [
                                                _createVNode(_component_Search)
                                              ]),
                                              _: 1 /* STABLE */
                                            })
                                          ]),
                                          _: 1 /* STABLE */
                                        }, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue"])
                                      ]),
                                      _createElementVNode("div", _hoisted_45, [
                                        (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.filteredShotAudioOptions, (audio) => {
                                          return (_openBlock(), _createElementBlock("button", {
                                            key: 'overview-audio-option:' + audio.name,
                                            type: "button",
                                            class: _normalizeClass(['shot-audio-option', { on: _ctx.isShotAudioBound(entry.shot.no, audio.name) }]),
                                            onClick: $event => (_ctx.toggleBindingOverviewAudio(entry, audio.name))
                                          }, [
                                            _createElementVNode("span", _hoisted_47, [
                                              _createVNode(_component_el_icon, null, {
                                                default: _withCtx(() => [
                                                  _createVNode(_component_Microphone)
                                                ]),
                                                _: 1 /* STABLE */
                                              })
                                            ]),
                                            _createElementVNode("span", null, [
                                              _createElementVNode("b", null, _toDisplayString(audio.displayName || audio.name), 1 /* TEXT */),
                                              _createElementVNode("small", null, _toDisplayString(audio.voiceName || '配音参考音频'), 1 /* TEXT */)
                                            ]),
                                            (_ctx.isShotAudioBound(entry.shot.no, audio.name))
                                              ? (_openBlock(), _createBlock(_component_el_icon, { key: 0 }, {
                                                  default: _withCtx(() => [
                                                    _createVNode(_component_Check)
                                                  ]),
                                                  _: 1 /* STABLE */
                                                }))
                                              : _createCommentVNode("v-if", true)
                                          ], 10 /* CLASS, PROPS */, _hoisted_46))
                                        }), 128 /* KEYED_FRAGMENT */)),
                                        (!_ctx.filteredShotAudioOptions.length)
                                          ? (_openBlock(), _createElementBlock("p", _hoisted_48, [
                                              _createVNode(_component_el_icon, null, {
                                                default: _withCtx(() => [
                                                  _createVNode(_component_Search)
                                                ]),
                                                _: 1 /* STABLE */
                                              }),
                                              _cache[9] || (_cache[9] = _createTextVNode(" 没有可用的人物音频", -1 /* CACHED */))
                                            ]))
                                          : _createCommentVNode("v-if", true)
                                      ])
                                    ])
                                  ]),
                                  _: 2 /* DYNAMIC */
                                }, 1032 /* PROPS, DYNAMIC_SLOTS */, ["visible", "onUpdate:visible", "onShow"]),
                                _createVNode(_component_el_popover, {
                                  visible: _ctx.isBindingOverviewPickerVisible(entry),
                                  "onUpdate:visible": $event => (_ctx.setBindingOverviewPickerVisible(entry, $event)),
                                  placement: "top-end",
                                  "fallback-placements": ['bottom-end','left','right'],
                                  width: 380,
                                  trigger: "click",
                                  persistent: false,
                                  "popper-class": "shot-picker-popper add-tag-popper binding-overview-picker",
                                  onShow: $event => (_ctx.openBindingOverviewPicker(entry))
                                }, {
                                  reference: _withCtx(() => [
                                    _createVNode(_component_el_button, {
                                      size: "small",
                                      plain: "",
                                      disabled: _ctx.isShotLocked(entry.shot),
                                      title: "给本镜添加素材"
                                    }, {
                                      default: _withCtx(() => [
                                        _createVNode(_component_el_icon, null, {
                                          default: _withCtx(() => [
                                            _createVNode(_component_Plus)
                                          ]),
                                          _: 1 /* STABLE */
                                        }),
                                        _cache[10] || (_cache[10] = _createElementVNode("span", null, "添加素材", -1 /* CACHED */))
                                      ]),
                                      _: 1 /* STABLE */
                                    }, 8 /* PROPS */, ["disabled"])
                                  ]),
                                  default: _withCtx(() => [
                                    _createElementVNode("div", _hoisted_49, [
                                      _createElementVNode("div", _hoisted_50, [
                                        (_ctx.bindingOverviewDialog.replaceTarget)
                                          ? (_openBlock(), _createElementBlock("strong", _hoisted_51, "替换素材：" + _toDisplayString(_ctx.bindingOverviewDialog.replaceTarget.name), 1 /* TEXT */))
                                          : (_openBlock(), _createElementBlock("strong", _hoisted_52, "添加素材到镜头 " + _toDisplayString(entry.shot.no), 1 /* TEXT */)),
                                        (_ctx.bindingOverviewDialog.replaceTarget)
                                          ? (_openBlock(), _createElementBlock("small", _hoisted_53, "请选择新的场景、人物、道具或特效"))
                                          : _createCommentVNode("v-if", true)
                                      ]),
                                      _createElementVNode("div", _hoisted_54, [
                                        _createVNode(_component_el_input, {
                                          modelValue: _ctx.addTagPanel.searchQuery,
                                          "onUpdate:modelValue": $event => ((_ctx.addTagPanel.searchQuery) = $event),
                                          size: "small",
                                          placeholder: "搜索人物、场景、道具或特效",
                                          clearable: ""
                                        }, {
                                          prefix: _withCtx(() => [
                                            _createVNode(_component_el_icon, null, {
                                              default: _withCtx(() => [
                                                _createVNode(_component_Search)
                                              ]),
                                              _: 1 /* STABLE */
                                            })
                                          ]),
                                          _: 1 /* STABLE */
                                        }, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue"]),
                                        _createVNode(_component_el_select, {
                                          modelValue: _ctx.addTagPanel.selectedCategory,
                                          "onUpdate:modelValue": $event => ((_ctx.addTagPanel.selectedCategory) = $event),
                                          teleported: false,
                                          size: "small",
                                          style: {"width":"100px","margin-left":"8px"}
                                        }, {
                                          default: _withCtx(() => [
                                            _createVNode(_component_el_option, {
                                              label: "全部",
                                              value: "all"
                                            }),
                                            _createVNode(_component_el_option, {
                                              label: "人物",
                                              value: "character"
                                            }),
                                            _createVNode(_component_el_option, {
                                              label: "群像",
                                              value: "group"
                                            }),
                                            _createVNode(_component_el_option, {
                                              label: "场景",
                                              value: "scene"
                                            }),
                                            _createVNode(_component_el_option, {
                                              label: "道具",
                                              value: "prop"
                                            }),
                                            _createVNode(_component_el_option, {
                                              label: "特效",
                                              value: "effect"
                                            }),
                                            _createVNode(_component_el_option, {
                                              label: "妖兽",
                                              value: "creature"
                                            })
                                          ]),
                                          _: 1 /* STABLE */
                                        }, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue"])
                                      ]),
                                      _createElementVNode("div", _hoisted_55, [
                                        (_openBlock(), _createElementBlock(_Fragment, null, _renderList(['character','group','scene','prop','effect','creature'], (c) => {
                                          return _withDirectives(_createElementVNode("div", {
                                            key: 'overview-' + c,
                                            class: "add-tag-cat-group"
                                          }, [
                                            _createElementVNode("div", _hoisted_56, [
                                              _createElementVNode("span", {
                                                class: _normalizeClass(["cat-dot", c])
                                              }, null, 2 /* CLASS */),
                                              _createTextVNode(_toDisplayString(_ctx.catLabel[c]), 1 /* TEXT */)
                                            ]),
                                            (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.filteredAddTagElements[c], (el) => {
                                              return (_openBlock(), _createElementBlock("span", {
                                                key: 'overview:' + c + ':' + el.name,
                                                class: _normalizeClass(['add-tag-item', { on: _ctx.isBindingOverviewTagManual(entry, c, el.name), bound: _ctx.isBindingOverviewTagBound(entry, c, el.name) }]),
                                                onClick: $event => (_ctx.addBindingOverviewTag(entry, c, el.name))
                                              }, [
                                                _createTextVNode(_toDisplayString(el.name), 1 /* TEXT */),
                                                (_ctx.isBindingOverviewTagBound(entry, c, el.name))
                                                  ? (_openBlock(), _createBlock(_component_el_icon, { key: 0 }, {
                                                      default: _withCtx(() => [
                                                        _createVNode(_component_Check)
                                                      ]),
                                                      _: 1 /* STABLE */
                                                    }))
                                                  : _createCommentVNode("v-if", true)
                                              ], 10 /* CLASS, PROPS */, _hoisted_57))
                                            }), 128 /* KEYED_FRAGMENT */))
                                          ]), [
                                            [_vShow, (_ctx.filteredAddTagElements[c] || []).length]
                                          ])
                                        }), 64 /* STABLE_FRAGMENT */)),
                                        (!Object.values(_ctx.filteredAddTagElements).some(arr => arr.length))
                                          ? (_openBlock(), _createElementBlock("p", _hoisted_58, [
                                              _createVNode(_component_el_icon, null, {
                                                default: _withCtx(() => [
                                                  _createVNode(_component_Search)
                                                ]),
                                                _: 1 /* STABLE */
                                              }),
                                              _cache[11] || (_cache[11] = _createTextVNode(" 元素库中暂无匹配素材", -1 /* CACHED */))
                                            ]))
                                          : _createCommentVNode("v-if", true)
                                      ])
                                    ])
                                  ]),
                                  _: 2 /* DYNAMIC */
                                }, 1032 /* PROPS, DYNAMIC_SLOTS */, ["visible", "onUpdate:visible", "onShow"]),
                                _createVNode(_component_el_button, {
                                  size: "small",
                                  text: "",
                                  loading: _ctx.aiBinding.running && _ctx.aiBinding.activeShotNo === String(entry.shot.no),
                                  disabled: _ctx.aiBinding.running || _ctx.isShotLocked(entry.shot),
                                  onClick: $event => (_ctx.runAiElementBinding({ shot: entry.shot, scope: 'single' }))
                                }, {
                                  default: _withCtx(() => [
                                    _createVNode(_component_el_icon, null, {
                                      default: _withCtx(() => [
                                        _createVNode(_component_MagicStick)
                                      ]),
                                      _: 1 /* STABLE */
                                    }),
                                    _cache[12] || (_cache[12] = _createElementVNode("span", null, "AI 复核", -1 /* CACHED */))
                                  ]),
                                  _: 1 /* STABLE */
                                }, 8 /* PROPS */, ["loading", "disabled", "onClick"]),
                                _createVNode(_component_el_button, {
                                  size: "small",
                                  type: "primary",
                                  plain: "",
                                  "data-binding-shot": entry.shot.item.id,
                                  onClick: $event => (_ctx.focusShotFromBindingOverview(entry))
                                }, {
                                  default: _withCtx(() => [
                                    _createVNode(_component_el_icon, null, {
                                      default: _withCtx(() => [
                                        _createVNode(_component_Aim)
                                      ]),
                                      _: 1 /* STABLE */
                                    }),
                                    _cache[13] || (_cache[13] = _createElementVNode("span", null, "定位修改", -1 /* CACHED */))
                                  ]),
                                  _: 1 /* STABLE */
                                }, 8 /* PROPS */, ["data-binding-shot", "onClick"]),
                                _createVNode(_component_el_button, {
                                  size: "small",
                                  type: "primary",
                                  plain: "",
                                  loading: _ctx.bindingOverviewVideoBusy(entry.shot),
                                  disabled: _ctx.bindingOverviewVideoBusy(entry.shot),
                                  title: _ctx.bindingOverviewVideoBusy(entry.shot) ? '视频任务处理中' : _ctx.bindingOverviewVideoStatus(entry.shot),
                                  onClick: $event => (_ctx.bindingOverviewGenerateVideo(entry))
                                }, {
                                  default: _withCtx(() => [
                                    (_ctx.shotVideoUrl(entry.shot.no) || _ctx.shotVideoStatus(entry.shot.no) === 'failed')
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
                                    _createElementVNode("span", null, _toDisplayString(_ctx.bindingOverviewVideoStatus(entry.shot)), 1 /* TEXT */)
                                  ]),
                                  _: 2 /* DYNAMIC */
                                }, 1032 /* PROPS, DYNAMIC_SLOTS */, ["loading", "disabled", "title", "onClick"])
                              ])
                            ], 64 /* STABLE_FRAGMENT */))
                          : _createCommentVNode("v-if", true)
                      ], 14 /* CLASS, STYLE, PROPS */, _hoisted_18)), [
                        [_directive_viewport_render, _ctx.bindingOverviewCardWindow.binding(entry.shot, position, String(_ctx.bindingOverviewDialog.anchorShotNo) === String(entry.shot.no) || _ctx.isBindingOverviewPickerVisible(entry) || _ctx.isBindingOverviewAudioPickerVisible(entry))]
                      ])
                    }), 128 /* KEYED_FRAGMENT */))
                  ]))
            ]))
      ]),
      _: 1 /* STABLE */
    }, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue", "title", "onOpened", "onClosed"])
  ], 2112 /* STABLE_FRAGMENT, DEV_ROOT_FRAGMENT */))
}
})(window.Vue);
