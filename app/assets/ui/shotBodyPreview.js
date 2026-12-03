(()=>{// 分镜正文结构化渲染：把「画面/运镜/台词…」标签、时间轴、【小节】提亮成带色 HTML。
const SHOT_BODY_KEY_KINDS = [
  [/^(画面|镜头|景别|构图|镜头特写|特写|视觉|画面内容)/, 'visual'],
  [/^(运镜|机位|镜头运动|摄影)/, 'camera'],
  [/^(台词|对白|旁白|OS|独白|字幕)/, 'line'],
  [/^(音效|音乐|BGM|声音|音频)/, 'audio'],
  [/^(背景|场景|环境|氛围|前景|中景|后景|世界坐标|固定世界)/, 'scene'],
  [/^(人物|角色|表演|动作|表情)/, 'actor'],
];
function shotBodyKeyKind(label) {
  for (const [re, kind] of SHOT_BODY_KEY_KINDS) {
    if (re.test(label)) return kind;
  }
  return 'meta';
}
function escapeShotHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
function escapeShotRegExp(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// While focused, the browser owns the plain-text draft and its selection.
// After editing, render the current storyboard even if its HTML didn't change.
const renderedPreviews = new WeakMap();
function showShotEditText(editor, text) {
  renderedPreviews.delete(editor);
  editor.textContent = text;
}
function shotPreviewDirective(editor, { value }) {
  if (typeof value !== 'string') {
    const { body, edit } = value;
    // A refreshed source can update a pristine editor. Once the user types,
    // leave the text and caret alone until they commit or cancel the draft.
    if (edit.originalText !== body && edit.text === edit.originalText) {
      edit.originalText = body;
      edit.text = body;
      showShotEditText(editor, body);
    }
    return;
  }
  if (renderedPreviews.get(editor) !== value) {
    editor.innerHTML = value;
    renderedPreviews.set(editor, value);
  }
}

function renderShotBodyHtml(body, options = {}) {
  const rawNames = Array.isArray(options.characterNames) ? options.characterNames : [];
  const names = [...new Set(rawNames.map((n) => String(n || '').trim()).filter((n) => n.length >= 2 && n.length <= 12))]
    .sort((a, b) => b.length - a.length);
  const speakerRe = names.length
    ? new RegExp(`^(\\s*)(${names.map(escapeShotRegExp).join('|')})((?:（[^）]{0,24}）|\\([^)]{0,24}\\))?)(\\s*[:：])((?:（[^）]{0,24}）|\\([^)]{0,24}\\))?)`)
    : null;
  const lines = String(body || '').split('\n');
  return lines.map((line) => {
    let html = escapeShotHtml(line);

    // [FOOTSTEP_SURFACE_MAP] 之类全大写音效/素材代号 → 代码芯片（任意位置）
    html = html.replace(/\[([A-Z][A-Z0-9_]{3,})\]/g, '<code class="sbk-token">$1</code>');

    // [0.0s-4.5s] 独占一行的时间轴段落头
    const wholeTime = html.match(/^\s*\[(\d+(?:\.\d+)?s?\s*[-–~]\s*\d+(?:\.\d+)?s?)\]\s*$/);
    if (wholeTime) return `<span class="sbk-time">⏱ ${wholeTime[1]}</span>`;

    // 【0-4s】【中景 固定镜头】时间+镜头段落头，后面可跟同行内容
    const seg = html.match(/^(\s*)【(\d+(?:\.\d+)?\s*[-–~]\s*\d+(?:\.\d+)?\s*[sS秒]?)】\s*(?:【([^】]{1,24})】)?\s*/);
    if (seg) {
      const rest = html.slice(seg[0].length);
      return `${seg[1]}<span class="sbk-time">⏱ ${seg[2]}</span>${seg[3] ? `<span class="sbk-cam">${seg[3]}</span>` : ''}${rest ? ' ' + rest : ''}`;
    }

    // 【小节标题】——独占一行或行首带同行内容
    const section = html.match(/^(\s*)【([^】]{1,30})】\s*/);
    if (section) {
      const rest = html.slice(section[0].length);
      return `${section[1]}<span class="sbk-section">${section[2]}</span>${rest ? ' ' + rest : ''}`;
    }

    // 生成段落N： 段落头
    const gen = html.match(/^(\s*)(生成段落\s*\d*)(\s*[:：])/);
    if (gen) return `${gen[1]}<span class="sbk-section">${gen[2].trim()}</span>${gen[3]}${html.slice(gen[0].length)}`;

    // [音效] 行：整行弱化，标签变音符胶囊
    const fx = html.match(/^(\s*)\[(音效|音乐|BGM|声音|音频)\]\s*/);
    if (fx) {
      const rest = html.slice(fx[0].length);
      return `${fx[1]}<span class="sbk-fxline"><b class="sbk sbk-audio">♪ ${fx[2]}</b> ${rest}</span>`;
    }

    // 台词行：行首是本镜头识别到的角色名 → 说话人高亮，（括号动作）弱化
    if (speakerRe) {
      const m = html.match(speakerRe);
      if (m) {
        const rest = html.slice(m[0].length);
        return `<span class="sbk-dialogue">${m[1]}<b class="sbk-speaker">${m[2]}</b>${m[3] ? `<i class="sbk-paren">${m[3]}</i>` : ''}${m[4]}${m[5] ? `<i class="sbk-paren">${m[5]}</i>` : ''}${rest}</span>`;
      }
    }

    // 行首「标签：」通用染色（2-10 字标签，已知类型给专属色，其余中性）
    html = html.replace(/^(\s*)([一-龥A-Za-z][一-龥A-Za-z/（）()·]{1,9})(\s*[:：])/, (whole, pad, label, colon) => {
      const kind = shotBodyKeyKind(label.trim());
      return `${pad}<b class="sbk sbk-${kind}">${label.trim()}</b>${colon}`;
    });
    return html;
  }).join('\n');
}

window.renderLocalShotBody=renderShotBodyHtml;})();