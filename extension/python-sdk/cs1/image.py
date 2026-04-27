"""Image class for pixel-level image manipulation."""

import base64
import os
from typing import Optional

from PIL import Image as PILImage

from cs1.media import Media
from cs1.pixel import Pixel
from cs1.samples import SampleImage
from cs1._bridge import send_image


class Image(Media):
    """An image that can be manipulated pixel by pixel.

    Example:
        img = Image("photo.jpg")
        for pixel in img:
            r, g, b = pixel.get_rgb()
            gray = (r + g + b) // 3
            pixel.set_rgb(gray, gray, gray)
        img.show("Grayscale")
    """

    def __init__(self, path: str) -> None:
        """Load an image from a file path.

        Args:
            path: Path to an image file (jpg, png, etc.)
        """
        pil_img = PILImage.open(path).convert("RGBA")
        self._width = pil_img.width
        self._height = pil_img.height
        self._data = bytearray(pil_img.tobytes())

    @property
    def width(self) -> int:
        """Get the width of the image in pixels."""
        return self._width

    @property
    def height(self) -> int:
        """Get the height of the image in pixels."""
        return self._height

    @classmethod
    def sample(cls, sample: SampleImage) -> "Image":
        """Load a built-in sample image.

        Args:
            sample: A SampleImage enum value (e.g., SampleImage.BEACH)

        Returns:
            The loaded sample image.
        """
        samples_dir = os.path.join(os.path.dirname(__file__), "samples")
        path = os.path.join(samples_dir, sample.value)

        if not os.path.exists(path):
            raise FileNotFoundError(f"Sample image not found: {path}")

        return cls(path)

    def get_pixel(self, x: int, y: int) -> Pixel:
        """Get a Pixel object at the given coordinates."""
        if not (0 <= x < self._width and 0 <= y < self._height):
            raise IndexError(f"Pixel ({x}, {y}) out of bounds for {self._width}x{self._height} image")
        return Pixel(self, x, y)

    def _get_pixel_value(self, x: int, y: int, channel: int) -> int:
        """Internal: get a single channel value for a pixel."""
        idx = (y * self._width + x) * 4 + channel
        return self._data[idx]

    def _set_pixel_value(self, x: int, y: int, channel: int, value: int) -> None:
        """Internal: set a single channel value for a pixel."""
        idx = (y * self._width + x) * 4 + channel
        self._data[idx] = value

    def show(self, title: Optional[str] = None) -> None:
        """Display the image in VSCode's Media Viewer."""
        pixels_b64 = base64.b64encode(bytes(self._data)).decode("ascii")
        send_image(
            width=self._width,
            height=self._height,
            pixels=pixels_b64,
            title=title
        )

    def save(self, path: str) -> None:
        """Save the image to a file."""
        pil_img = PILImage.frombytes("RGBA", (self._width, self._height), bytes(self._data))

        # Convert to RGB if saving as JPEG (doesn't support alpha)
        if path.lower().endswith((".jpg", ".jpeg")):
            pil_img = pil_img.convert("RGB")

        pil_img.save(path)

    def copy(self) -> "Image":
        """Create a copy of this image."""
        new_img = object.__new__(Image)
        new_img._width = self._width
        new_img._height = self._height
        new_img._data = bytearray(self._data)
        return new_img

    def __iter__(self):
        """Iterate over all pixels in the image (row by row).

        Example:
            for pixel in img:
                r, g, b = pixel.get_rgb()
                gray = (r + g + b) // 3
                pixel.set_rgb(gray, gray, gray)
        """
        for y in range(self._height):
            for x in range(self._width):
                yield self.get_pixel(x, y)

    def __repr__(self) -> str:
        return f"Image({self._width}x{self._height})"
