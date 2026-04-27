"""Communication bridge between Python and VSCode extension via HTTP."""

import json
import os
import urllib.request
import urllib.error
from typing import Optional


def _get_server_url() -> Optional[str]:
    """Get the CS1 extension server URL from environment."""
    port = os.environ.get("CS1_PORT")
    if port is None:
        return None
    return f"http://localhost:{port}"


def _post_message(endpoint: str, message: dict) -> bool:
    """POST a JSON message to the extension server.

    Returns True if successful, False if server not available.
    """
    server_url = _get_server_url()
    if server_url is None:
        print("[cs1] Warning: CS1_PORT not set. Run from VSCode with CS1 Assistant extension.")
        return False

    url = f"{server_url}/{endpoint}"
    data = json.dumps(message).encode("utf-8")

    req = urllib.request.Request(
        url,
        data=data,
        headers={"Content-Type": "application/json"}
    )

    try:
        with urllib.request.urlopen(req, timeout=5) as response:
            return response.status == 200
    except urllib.error.URLError as e:
        print(f"[cs1] Warning: Could not connect to CS1 extension: {e}")
        return False


def send_image(
    width: int,
    height: int,
    pixels: str,
    title: Optional[str] = None
) -> None:
    """Send an image to VSCode for display.

    Args:
        width: Image width in pixels
        height: Image height in pixels
        pixels: Base64-encoded RGBA pixel data
        title: Optional title for the image
    """
    message = {
        "width": width,
        "height": height,
        "format": "rgba",
        "pixels": pixels,
    }
    if title is not None:
        message["title"] = title

    _post_message("image", message)
