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

function imageSize(ctx) {
  if (ctx.size) return ctx.size;
  if (ctx.resolution) return ctx.resolution;
  const presets = {'1:1':'2048x2048','16:9':'2848x1600','9:16':'1600x2848','4:3':'2304x1728','3:4':'1728x2304','3:2':'2496x1664','2:3':'1664x2496','21:9':'3136x1344'};
  if (!ctx.ratio) return '2K';
  if (!presets[ctx.ratio]) throw new Error('请在画面设置中指定方舟支持的尺寸。');
  return presets[ctx.ratio];
}

export default {
  listModels(ctx, sdk) {
    return catalog(ctx, sdk, 'seedream', 'image');
  },

  submit(ctx, sdk) {
    const images = (ctx.references || []).map(imageSource);
    const count = Number(ctx.channel.config?.maxImages || 1);
    if (!Number.isInteger(count) || count < 1 || count > 15) throw new Error('组图数量应为 1 至 15。');
    const body = {model: ctx.model, prompt: ctx.prompt, response_format: 'url', size: imageSize(ctx)};
    if (images.length) body.image = images.length === 1 ? images[0] : images;
    if (count > 1) {
      body.sequential_image_generation = 'auto';
      body.sequential_image_generation_options = {max_images: count};
    }
    const response = request(ctx, sdk, '/images/generations', 'POST', body);
    if (!response.ok) return rejected(response);
    const data = response.json?.data;
    if (!Array.isArray(data)) return {status: 'unknown'};
    const outputs = [];
    for (const item of data) {
      if (typeof item?.url === 'string' && item.url) outputs.push({url: item.url});
      else if (typeof item?.b64_json === 'string' && item.b64_json) {
        const mime = item.output_format === 'png' || item.b64_json.startsWith('iVBOR') ? 'image/png' : 'image/jpeg';
        outputs.push({base64: item.b64_json, mime});
      }
    }
    if (outputs.length) return {status: 'succeeded', outputs};
    const failure = data.find(item => errorCode(item));
    return failure ? {status:'failed', error:'方舟未生成图片：' + errorCode(failure)} : {status:'unknown'};
  },

  poll() {
    return {status: 'unknown'};
  }
};
