"Test the unique lifecycle of the payload; only process directories registered by this module in the exclusive root."
from pathlib import Path
from contextlib import contextmanager
from functools import wraps
import argparse
import ctypes
import hashlib
import json
import os
import re
import shutil
import stat
import sys
import time
import uuid

REPOSITORY = Path(__file__).resolve().parents[2]
ROOTS = {"native": REPOSITORY / ".cache/issue_tracking/native",
         "test": REPOSITORY / ".cache/test_runs"}
PAYLOADS = {"native": ("host", "user_data", "appdata", "localappdata", "workspace", "corpus"),
            "test": ("work",)}
MARKER = "test_artifacts.json"
# Verified Windows Typora 1.14.10 installer, also identical in 1.14.18.
FACTORY_PNG_SET = (53, 2177096, "07f88c0a6183ff70397b76e34d28df28025e62a90c54d2c18a10148aa9130c52")


def process_identity(pid):
    "Start identity blocking PID reuse; if unable to query, conservatively assume the process is still alive."
    if os.name != "nt":
        try:
            return Path(f"/proc/{pid}/stat").read_text().split(") ", 1)[1].split()[19]
        except FileNotFoundError:
            return None
        except OSError:
            return "unknown"
    kernel = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel.OpenProcess.restype = ctypes.c_void_p
    kernel.OpenProcess.argtypes = [ctypes.c_ulong, ctypes.c_int, ctypes.c_ulong]
    kernel.CloseHandle.argtypes = [ctypes.c_void_p]
    kernel.GetExitCodeProcess.argtypes = [ctypes.c_void_p, ctypes.c_void_p]
    kernel.GetProcessTimes.argtypes = [ctypes.c_void_p] + [ctypes.c_void_p] * 4
    handle = kernel.OpenProcess(0x1000, False, pid)
    if not handle:
        return None if ctypes.get_last_error() == 87 else "unknown"
    try:
        exit_code = ctypes.c_ulong()
        if kernel.GetExitCodeProcess(handle, ctypes.byref(exit_code)) and exit_code.value != 259:
            return None
        values = [ctypes.c_ulonglong() for _ in range(4)]
        if not kernel.GetProcessTimes(handle, *(ctypes.byref(value) for value in values)):
            return "unknown"
        return str(values[0].value)
    finally:
        kernel.CloseHandle(handle)


def linked_info(info):
    return stat.S_ISLNK(info.st_mode) or bool(getattr(info, "st_file_attributes", 0) & 0x400)


def linked(path):
    return linked_info(path.lstat())


def load(directory):
    directory = Path(directory).absolute()
    kind = next((key for key, root in ROOTS.items() if directory.parent == root), None)
    if not kind or not re.fullmatch(r"[a-f0-9]{32}", directory.name):
        raise ValueError("目录不在测试产物根内")
    # The root and mark themselves cannot go through junction to the user directory.
    for parent in (directory, *directory.parents):
        if linked(parent):
            raise ValueError("测试目录不能经过链接")
        if parent == REPOSITORY:
            break
    marker = directory / MARKER
    if linked(marker):
        raise ValueError("测试标记不能是链接")
    data = json.loads(marker.read_text(encoding="utf-8"))
    if data.get("schema") != 1 or data.get("kind") != kind or data.get("id") != directory.name:
        raise ValueError("测试所有权标记不匹配")
    return directory, data


@contextmanager
def locked_directory(directory):
    # The OS lock is released when the process exits; mark updates and cleanups are mutually exclusive, without leaving irrecoverable lock reservations.
    directory, _ = load(directory)
    lock_path = directory / "artifact.lock"
    if lock_path.exists() and linked(lock_path):
        raise ValueError("测试锁不能是链接")
    with lock_path.open("a+b") as handle:
        handle.seek(0, 2)
        if handle.tell() == 0:
            handle.write(b"0")
            handle.flush()
        handle.seek(0)
        if os.name == "nt":
            import msvcrt
            msvcrt.locking(handle.fileno(), msvcrt.LK_LOCK, 1)
        else:
            import fcntl
            fcntl.flock(handle, fcntl.LOCK_EX)
        try:
            yield
        finally:
            handle.seek(0)
            if os.name == "nt":
                msvcrt.locking(handle.fileno(), msvcrt.LK_UNLCK, 1)
            else:
                fcntl.flock(handle, fcntl.LOCK_UN)


def serialized(operation):
    @wraps(operation)
    def run(directory, *args, **kwargs):
        with locked_directory(directory):
            try:
                return operation(directory, *args, **kwargs)
            except (OSError, ValueError, RuntimeError) as error:
                if operation.__name__ == "finish":
                    root, data = load(directory)
                    data["cleanup_error"] = str(error)
                    save(root, data)
                raise
    return run


def remove_readonly(operation, path, error):
    # The Git object may be read-only in Windows; only retry the original delete operation within verified payload.
    if isinstance(error[1], FileNotFoundError):
        return
    if linked(Path(path)):
        raise error[1]
    if getattr(error[1], "winerror", None) in (32, 33):
        raise error[1]
    os.chmod(path, stat.S_IWRITE | stat.S_IREAD)
    operation(path)


def save(directory, data):
    temporary = directory / (MARKER + ".tmp")
    if temporary.exists() and linked(temporary):
        raise ValueError("测试标记临时文件不能是链接")
    temporary.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    temporary.replace(directory / MARKER)


def create(kind, owner_pid, keep_json=False):
    for result in sweep(apply=True):
        if "error" in result:
            print(json.dumps(result, ensure_ascii=False), file=sys.stderr)
    for parent in (ROOTS[kind], *ROOTS[kind].parents):
        if parent.exists() and linked(parent):
            raise ValueError("测试根不能经过链接")
        if parent == REPOSITORY:
            break
    directory = ROOTS[kind] / uuid.uuid4().hex
    directory.mkdir(parents=True)
    parent = os.environ.get("TYPORA_QUALITY_ARTIFACT")
    owner = {"quality_parent": parent} if parent and re.fullmatch(r"[a-f0-9]{32}", parent) else {}
    save(directory, {**owner, "schema": 1, "id": directory.name, "kind": kind, "created": time.time(),
                     "keep_json": keep_json, "state": "prepared", "owner_pid": owner_pid, "processes": {str(owner_pid): process_identity(owner_pid)}})
    if kind == "test":
        (directory / "work").mkdir()
    return directory


@serialized
def claim(directory, pid, child=False):
    directory, data = load(directory)
    if data.get("state") == "cleaned":
        raise ValueError("测试载荷已经回收")
    if not child:
        data["processes"].pop(str(data.get("owner_pid")), None)
        data["owner_pid"] = pid
    data["processes"][str(pid)] = process_identity(pid)
    data["state"] = "running"
    save(directory, data)


def active(data, ignore_pid=None):
    for pid, identity in data["processes"].items():
        if int(pid) == ignore_pid:
            continue
        current = process_identity(int(pid))
        if current is not None and (current == "unknown" or identity == "unknown" or current == identity):
            return True
    return False


def factory_host_images(resources, files):
    images = sorted((file for file in files if file.suffix.lower() == ".png" and file.is_relative_to(resources)),
                    key=lambda file: file.relative_to(resources).as_posix())
    count, size, fingerprint = FACTORY_PNG_SET
    if len(images) != count:
        return set()
    checksum = hashlib.sha256()
    try:
        if sum(file.stat().st_size for file in images) != size:
            return set()
        for file in images:
            checksum.update(file.relative_to(resources).as_posix().encode("utf-8") + b"\0")
            checksum.update(hashlib.sha256(file.read_bytes()).digest())
    except FileNotFoundError:
        return set()
    return set(images) if checksum.hexdigest() == fingerprint else set()


@serialized
def finish(directory, status, owner_pid=None):
    directory, data = load(directory)
    if data.get("state") == "cleaned":
        return data
    if owner_pid is not None and data["processes"].get(str(owner_pid)) != process_identity(owner_pid):
        raise ValueError("只有登记的当前进程可结束测试")
    if active(data, owner_pid):
        raise RuntimeError("测试子进程仍在运行，暂不清理")
    data["result"] = status
    if os.environ.get("TYPORA_KEEP_TEST_WORK") == "1":
        data["state"] = "retained"
        save(directory, data)
        return data
    evidence = directory / "evidence"
    if evidence.exists():
        for folder, dirs, names in os.walk(evidence):
            if any(linked(entry) for entry in [Path(folder)] + [Path(folder) / name for name in dirs + names]):
                raise ValueError("证据目录不能包含链接")
    targets = [directory / name for name in PAYLOADS[data["kind"]] if (directory / name).exists()]
    # All boundaries are first verified, then copied as evidence, and finally deleted. In case of errors, keep the payload for review.
    files = []
    reclaimed = 0
    for target in targets:
        for folder, dirs, names in os.walk(target):
            for entry in [Path(folder)] + [Path(folder) / name for name in dirs + names]:
                try:
                    info = entry.lstat()
                except FileNotFoundError:
                    continue  # Chromium can release transient profile files while exiting.
                if linked_info(info):
                    raise ValueError(f"测试载荷包含链接，保留现场：{entry}")
                if stat.S_ISREG(info.st_mode):
                    files.append(entry)
                    reclaimed += info.st_size
    factory = factory_host_images(directory / "host/resources", files) if data["kind"] == "native" else set()
    for source in files:
        if source in factory:
            continue
        if source.suffix.lower() in (".log", ".png") or source.name in ("checks.json", "result.json", "setup.json", "failure.html") or (data.get("keep_json") and source.suffix.lower() == ".json"):
            target = evidence / source.relative_to(directory)
            target.parent.mkdir(parents=True, exist_ok=True)
            try:
                shutil.copyfile(source, target)
            except FileNotFoundError:
                if source.exists():
                    raise
    for target in targets:
        # Recheck the final goal, prohibit deletion of the root directory or external paths.
        if target.parent != directory or target.name not in PAYLOADS[data["kind"]] or linked(target):
            raise ValueError("清理目标发生变化")
        # A released Chromium process can leave a delete-pending file for a few seconds.
        deadline = time.monotonic() + 15
        while target.exists():
            if linked(target):
                raise ValueError("清理目标发生变化")
            try:
                shutil.rmtree(target, onerror=remove_readonly)
                break
            except PermissionError as error:
                if getattr(error, "winerror", None) not in (5, 32, 33) or time.monotonic() >= deadline:
                    raise
                time.sleep(0.25)
    data.pop("cleanup_error", None)
    data.update(state="cleaned", finished=time.time(), payload_bytes=reclaimed)
    save(directory, data)
    return data


def finish_children(directory, owner_pid, status):
    _, owner = load(directory)
    if owner["kind"] != "test" or owner["owner_pid"] != owner_pid or owner["processes"].get(str(owner_pid)) != process_identity(owner_pid):
        raise ValueError("Only the current quality run may finish its child cases")
    for root in ROOTS.values():
        if not root.is_dir():
            continue
        for child in root.iterdir():
            if not re.fullmatch(r"[a-f0-9]{32}", child.name) or linked(child) or not (child / MARKER).is_file():
                continue
            child, data = load(child)
            if data.get("quality_parent") == owner["id"] and data["state"] != "cleaned":
                finish(child, status)


def sweep(apply=False):
    results = []
    for root in ROOTS.values():
        if not root.exists():
            continue
        for directory in root.iterdir():
            if not directory.is_dir() or not (directory / MARKER).is_file():
                continue
            try:
                directory, data = load(directory)
                if data.get("state") == "cleaned" or time.time() - data["created"] < 86400 or active(data):
                    continue
                results.append({"directory": str(directory), "action": "reclaim"})
                if apply:
                    finish(directory, "abandoned")
            except (OSError, ValueError, RuntimeError) as error:
                results.append({"directory": str(directory), "error": str(error)})
    return results


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["create", "claim", "finish", "finish-children", "sweep"])
    parser.add_argument("directory", nargs="?")
    parser.add_argument("--kind", choices=ROOTS, default="test")
    parser.add_argument("--pid", type=int, default=os.getppid())
    parser.add_argument("--child", action="store_true")
    parser.add_argument("--keep-json", action="store_true")
    parser.add_argument("--status", default="finished")
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    if args.action == "create":
        print(create(args.kind, args.pid, args.keep_json))
    elif args.action == "claim":
        claim(args.directory, args.pid, args.child)
    elif args.action == "finish-children":
        finish_children(args.directory, args.pid, args.status)
    elif args.action == "finish":
        print(json.dumps(finish(args.directory, args.status, args.pid), ensure_ascii=False))
    else:
        print(json.dumps(sweep(args.apply), ensure_ascii=False, indent=2))
