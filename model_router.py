"""Optional ordered text-model channels, bounded dispatch and side-by-side results."""
import base64
import re
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager

from studio_ai import check_base, protect_secret
from studio_store import Problem, atomic_write, json_bytes, object_only, parse_json


class ModelIssue(Problem):
    def __init__(self, status, category, message, switch=False, retry_after=0):
        super().__init__(status, message)
        self.category = category
        self.switch = switch
        self.retry_after = retry_after
        self.details = {"category": category}
        if retry_after:
            self.details["retryAfter"] = retry_after


def http_issue(status, retry=None, code=""):
    code = code.lower() if isinstance(code, str) else ""
    if code in {"content_policy_violation", "content_filter", "safety_violation", "moderation_blocked"}:
        return ModelIssue(422, "content_policy", "服务商拒绝了这项内容请求。")
    if status == 429 or code in {"insufficient_quota", "billing_hard_limit_reached"}:
        quota = code in {"insufficient_quota", "billing_hard_limit_reached"}
        seconds = min(300, max(1, int(retry))) if isinstance(retry,str) and re.fullmatch(r"\d{1,6}", retry) else 30
        return ModelIssue(429, "quota" if quota else "rate_limit", "渠道额度暂不可用。" if quota else "渠道已限流。",
                          True, seconds)
    if status == 401 or code in {"invalid_api_key","model_access_denied"}:
        return ModelIssue(502, "authentication", "渠道密钥无效或未开通此模型。", True)
    if status == 404 or code in {"model_not_found","model_not_available"}:
        return ModelIssue(502, "model_unavailable", "服务地址或指定模型不可用。", True)
    if status == 503:
        return ModelIssue(503, "unavailable", "服务商暂时无法接收请求。", True, 10)
    if status in (408, 500, 502, 504) or status >= 500:
        return ModelIssue(502, "upstream_uncertain", f"渠道返回 HTTP {status}，未能确认生成结果。")
    if status == 403:
        return ModelIssue(403, "refused", "服务商拒绝了这次请求。")
    return ModelIssue(502, "request_rejected", f"模型服务返回 HTTP {status}，请核对模型与输入。")


def flag(value, key, default):
    result = value.get(key, default)
    if type(result) is not bool:
        raise Problem(400, "模型路由开关格式无效。")
    return result


ROUTING_TASKS = {"novel", "extraction", "adaptation", "script", "storyboard", "binding", "agent"}


class TextRouter:
    def __init__(self, store):
        self.path = store.folder / "text-router-private.json"
        self.lock = threading.RLock()
        self.state = {"enabled":False, "autoFallback":False, "retryCount":0, "taskRoutes":{}, "defaultId":"", "channels":[], "order":[], "revision":0}
        if self.path.exists():
            self.state.update(object_only(parse_json(self.path.read_bytes())))
        self.active = {}
        self.cooldowns = {}
        self.groups = threading.BoundedSemaphore(2)

    def public(self):
        with self.lock:
            channels = [{**{k:c[k] for k in ("id","name","baseURL","model","enabled")},
                         "hasKey":bool(c["key"])} for c in self.state["channels"]]
            return {**{k:self.state[k] for k in ("enabled","autoFallback","retryCount","defaultId","revision","taskRoutes")},
                    "channels":channels, "order":list(self.state["order"])}

    def update(self, value):
        value = object_only(value)
        with self.lock:
            prev = self.state
            if "revision" in value and (type(value["revision"]) is not int or value["revision"] != prev["revision"]):
                raise Problem(409, "模型设置已在其他窗口修改，请刷新后再保存。")
            old = {c["id"]:c for c in prev["channels"]}
            channels = old.copy()
            if "channels" in value:
                rows = value["channels"]
                if not isinstance(rows, list) or len(rows)>24:
                    raise Problem(400, "最多保存 24 个文本模型渠道。")
                channels = {}
                for row in rows:
                    row = object_only(row)
                    ident = row.get("id")
                    if not isinstance(ident,str) or not re.fullmatch(r"[a-zA-Z0-9_-]{1,128}",ident) or ident in channels or ident == "__legacy__":
                        raise Problem(400, "渠道编号无效或重复。")
                    prior = old.get(ident,{})
                    channel = {"id":ident,"enabled":flag(row,"enabled",prior.get("enabled",True))}
                    for field, limit in (("name",100),("model",256)):
                        item = row.get(field, prior.get(field,""))
                        if not isinstance(item,str) or not 0<len(item.strip())<=limit or any(ord(c)<32 for c in item):
                            raise Problem(400, "每个渠道需要名称和模型 ID。")
                        channel[field] = item.strip()
                    base = check_base(row.get("baseURL",prior.get("baseURL","")))
                    if not base:
                        raise Problem(400,"请填写渠道的 API 根地址。")
                    key = prior.get("key","") if base == prior.get("baseURL") else ""
                    if "apiKey" in row:
                        secret = row["apiKey"]
                        if not isinstance(secret,str) or len(secret)>8192 or any(ord(c)<32 for c in secret):
                            raise Problem(400,"渠道密钥格式无效。")
                        key = base64.b64encode(protect_secret(secret.strip().encode(),True)).decode()
                    channels[ident] = {**channel,"baseURL":base,"key":key}
            order = value.get("order",[i for i in prev["order"] if i in channels])
            if (not isinstance(order,list) or any(not isinstance(i,str) or i not in channels for i in order)
                    or len(order) != len(set(order))):
                raise Problem(400,"渠道顺序包含无效或重复的编号。")
            order = list(order) + [i for i in channels if i not in order]
            enabled = flag(value,"enabled",prev["enabled"])
            preferred = value.get("defaultId",prev["defaultId"])
            available = [i for i in order if channels[i]["enabled"]]
            if not isinstance(preferred,str) or preferred not in available:
                if "defaultId" in value and preferred:
                    raise Problem(400,"默认渠道需要存在且处于启用状态。")
                preferred = next(iter(available),"")
            if enabled and not preferred:
                raise Problem(400,"请先添加并启用至少一个渠道。")
            retries = value.get("retryCount", prev["retryCount"])
            if type(retries) is not int or not 0 <= retries <= 3:
                raise Problem(400,"单模型重试次数应在 0 到 3 之间。")
            incoming = value.get("taskRoutes", prev["taskRoutes"])
            if not isinstance(incoming, dict) or any(k not in ROUTING_TASKS for k in incoming):
                raise Problem(400, "无法识别任务路由。")
            task_routes = {}
            for task, route in incoming.items():
                route = object_only(route)
                first, backups = route.get("primary", ""), route.get("fallbacks")
                if not isinstance(first, str) or (backups is not None and
                    (not isinstance(backups, list) or len(backups)>24 or any(not isinstance(c,str) for c in backups))):
                    raise Problem(400, "任务模型和备用顺序格式无效。")
                task_routes[task] = {"primary":first if first in available else "",
                                     "fallbacks":None if backups is None else list(dict.fromkeys(c for c in backups if c in available and c != first))}
            new = {"enabled":enabled,"retryCount":retries,"taskRoutes":task_routes,"autoFallback":flag(value,"autoFallback",prev["autoFallback"]),
                   "defaultId":preferred,"channels":list(channels.values()),"order":order,"revision":prev["revision"]+1}
            atomic_write(self.path,json_bytes(new))
            self.state = new
            self.cooldowns = {i:t for i,t in self.cooldowns.items() if channels.get(i) == old.get(i) and i in channels}
            return self.public()

    def plan(self, value, compare, legacy):
        with self.lock:
            cfg = self.state
            channels = {c["id"]:c for c in cfg["channels"] if c["enabled"]}
            if compare:
                ids = value.get("modelIds")
                if (not isinstance(ids,list) or not 2<=len(ids)<=4
                        or any(not isinstance(i,str) or i not in channels for i in ids) or len(set(ids))!=len(ids)):
                    raise Problem(400,"请选择 2 到 4 个不同且已启用的模型渠道。")
                return [channels[i] for i in ids]
            selected = value.get("modelId","")
            if not isinstance(selected,str) or selected and selected not in channels:
                raise Problem(400,"所选文本模型渠道不可用。")
            if not cfg["enabled"] and not selected:
                base,model,key = legacy
                return [{"id":"__legacy__","name":"默认文本连接","baseURL":base,"model":model,"key":key}]
            task = value.get("task")
            route = cfg["taskRoutes"].get(task, {}) if isinstance(task, str) and cfg["enabled"] and not selected else {}
            primary = selected or route.get("primary") or cfg["defaultId"]
            if primary not in channels:
                raise Problem(400,"请配置一个已启用的文本模型。")
            switch = flag(value,"fallback",cfg["autoFallback"] and not selected)
            result = [channels[primary]]
            seen = {(channels[primary]["baseURL"],channels[primary]["model"])}
            fallback_order = route.get("fallbacks")
            if fallback_order is None:
                fallback_order = cfg["order"]
            for key in fallback_order if switch else []:
                row = channels.get(key)
                if row and (row["baseURL"],row["model"]) not in seen:
                    seen.add((row["baseURL"],row["model"]))
                    result.append(row)
            return result

    @contextmanager
    def slot(self, row):
        identity = row["id"]
        with self.lock:
            remaining = self.cooldowns.get(identity,0) - time.monotonic()
            if remaining > 0:
                raise ModelIssue(429,"cooldown","渠道正等待限流或服务冷却结束。",True,int(remaining)+1)
            if sum(self.active.values()) >= 8:
                raise ModelIssue(429,"local_capacity","正在处理 8 个文本请求，请稍后再试。")
            if self.active.get(identity,0) >= 2:
                raise ModelIssue(429,"channel_busy","该渠道正在处理两个文本请求。",True)
            self.active[identity] = self.active.get(identity,0)+1
        try:
            yield
        except ModelIssue as exc:
            if exc.retry_after and identity != "__legacy__":
                with self.lock:
                    current = next((c for c in self.state["channels"] if c["id"]==identity),None)
                    if current == row:
                        self.cooldowns[identity] = time.monotonic()+exc.retry_after
            raise
        finally:
            with self.lock:
                self.active[identity] -= 1
                if not self.active[identity]: del self.active[identity]

    def dispatch(self, rows, compare, execute):
        def attempt(row):
            meta = {"channelId":row["id"],"channelName":row["name"],"model":row["model"]}
            try:
                with self.lock:
                    retries = self.state["retryCount"] if self.state["enabled"] and row["id"] != "__legacy__" else 0
                with self.slot(row):
                    for retry in range(retries+1):
                        try:
                            answer = execute(row)
                            break
                        except ModelIssue as issue:
                            if retry == retries or issue.category not in ("rate_limit", "unavailable") or issue.retry_after > 30:
                                raise
                            time.sleep(max(2**retry, issue.retry_after))
                            meta["retries"] = retry+1
                return {**meta,**answer,"status":"success"}, None
            except Problem as exc:
                category = getattr(exc,"category","configuration" if exc.status==400 else "cancelled" if exc.status==409 else "invalid_response")
                return {**meta,"status":"error","category":category,"error":str(exc)}, exc
        if compare:
            if not self.groups.acquire(blocking=False):
                raise ModelIssue(429,"local_capacity","已有两个模型对比正在进行。")
            try:
                with ThreadPoolExecutor(max_workers=len(rows),thread_name_prefix="model-compare") as pool:
                    return {"results":[result for result,_ in pool.map(attempt,rows)]}
            finally:
                self.groups.release()
        attempts = []
        for row in rows:
            result, failure = attempt(row)
            attempts.append({k:v for k,v in result.items() if k not in ("text","error")})
            if not failure:
                return {**result,"attempts":attempts}
            if not getattr(failure,"switch",False):
                break
        failure.details = {**getattr(failure,"details",{}),"category":result["category"],"attempts":attempts}
        raise failure
