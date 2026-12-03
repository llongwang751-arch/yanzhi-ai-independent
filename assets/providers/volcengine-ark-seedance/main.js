function request(ctx, sdk, path, method, body) {
  if (!ctx.channel.apiKey) throw new Error('请填写火山方舟 API Key。');
  return sdk.request({
    url: ctx.channel.baseUrl.replace(/\/+$/, '') + path,
    method,
    headers: {Authorization: 'Bearer ' + ctx.channel.apiKey},
    ...(body ? {json: body} : {}),
    timeoutMs: 120000
  });
}

function catalog(ctx, sdk, family, kind) {
  const response = request(ctx, sdk, '/models', 'GET');
  if (!response.ok || !Array.isArray(response.json?.data)) {
    throw new Error('方舟未返回模型目录，HTTP ' + response.status);
  }
  return response.json.data
    .filter(model => typeof model?.id === 'string' && model.id.toLowerCase().includes(family) &&
      (!Array.isArray(model.modalities?.output_modalities) || model.modalities.output_modalities.includes(kind)))
    .map(model => ({id: model.id, name: model.name ? model.name + ' · ' + model.id : model.id, kind}));
}

function imageSource(ref) {
  if (ref?.kind !== 'image') throw new Error('此模式需要图片参考。');
  if (typeof ref.url === 'string' && /^https:\/\//i.test(ref.url)) return ref.url;
  if (typeof ref.base64 !== 'string' || !ref.base64 || !/^image\/(?:png|jpeg|webp|gif|bmp|tiff|heic|heif)$/i.test(ref.mime || '')) {
    throw new Error('无法读取参考图片。');
  }
  return 'data:' + ref.mime + ';base64,' + ref.base64;
}

function errorCode(value) {
  const code = value?.error?.code;
  return typeof code === 'string' && /^[a-zA-Z0-9._-]{1,150}$/.test(code) ? code : '';
}

function rejected(response, taskId) {
  const code = errorCode(response.json);
  const task = taskId ? {taskId} : {};
  if ([400, 413, 415, 422].includes(response.status) && code) {
    return {status: 'failed', ...task, error: '方舟拒绝本次请求：' + code};
  }
  return {status: 'unknown', ...task, state: {httpStatus: response.status, code}};
}

export default {
  listModels(ctx, sdk) {
    return catalog(ctx, sdk, 'seedance', 'video');
  },

  submit(ctx, sdk) {
    const refs = ctx.references || [];
    if (refs.length > 2) throw new Error('首尾帧模式最多接收两张图。');
    const content = [{type: 'text', text: ctx.prompt}];
    refs.forEach((ref, index) => content.push({
      type: 'image_url',
      image_url: {url: imageSource(ref)},
      role: index === 0 ? 'first_frame' : 'last_frame'
    }));
    const body = {model: ctx.model, content};
    if (ctx.ratio) body.ratio = ctx.ratio;
    if (ctx.duration != null) body.duration = ctx.duration;
    if (ctx.resolution) body.resolution = ctx.resolution;
    if (typeof ctx.generateAudio === 'boolean') body.generate_audio = ctx.generateAudio;
    const response = request(ctx, sdk, '/contents/generations/tasks', 'POST', body);
    if (!response.ok) return rejected(response);
    const id = response.json?.id;
    return typeof id === 'string' && id ? {status: 'submitted', taskId: id} : {status: 'unknown'};
  },

  poll(ctx, sdk) {
    if (!ctx.taskId) return {status: 'unknown'};
    const taskId = ctx.taskId;
    const response = request(ctx, sdk, '/contents/generations/tasks/' + encodeURIComponent(taskId), 'GET');
    if (!response.ok) return rejected(response, taskId);
    const result = response.json;
    if (!result || result.id !== taskId) return {status: 'unknown', taskId};
    if (result.status === 'queued') return {status: 'submitted', taskId};
    if (result.status === 'running') return {status: 'running', taskId};
    if (['failed','cancelled','expired'].includes(result.status)) {
      return {status: 'failed', taskId, error: '方舟任务状态 ' + result.status + (errorCode(result) ? ' · ' + errorCode(result) : '')};
    }
    if (result.status === 'succeeded' && typeof result.content?.video_url === 'string' && result.content.video_url) {
      return {status: 'succeeded', taskId, outputs: [{url: result.content.video_url}]};
    }
    return {status: 'unknown', taskId};
  }
};
