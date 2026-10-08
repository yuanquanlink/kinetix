import ssl
import time
import urllib.request


proxy_url = "http://127.0.0.1:7897"
opener = urllib.request.build_opener(
    urllib.request.ProxyHandler({"http": proxy_url, "https": proxy_url}),
    urllib.request.HTTPSHandler(context=ssl.create_default_context()),
)

for target in ("https://chatgpt.com/", "https://developers.openai.com/"):
    print(target)
    for attempt in range(1, 11):
        started = time.perf_counter()
        request = urllib.request.Request(target, method="HEAD", headers={"User-Agent": "Codex-network-probe"})
        try:
            with opener.open(request, timeout=15) as response:
                elapsed = time.perf_counter() - started
                print(f"  {attempt:02d}: HTTP {response.status} in {elapsed:.2f}s")
        except Exception as exc:
            elapsed = time.perf_counter() - started
            print(f"  {attempt:02d}: {type(exc).__name__}: {exc} in {elapsed:.2f}s")
