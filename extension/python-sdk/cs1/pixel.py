"""Pixel class for image manipulation."""

from typing import Tuple, TYPE_CHECKING

if TYPE_CHECKING:
    from cs1.image import Image


class Pixel:
    """Represents a single pixel in an image with RGBA values."""

    def __init__(self, image: "Image", x: int, y: int) -> None:
        self._image = image
        self._x = x
        self._y = y

    @property
    def x(self) -> int:
        """Get the x coordinate of this pixel."""
        return self._x

    @property
    def y(self) -> int:
        """Get the y coordinate of this pixel."""
        return self._y

    def get_red(self) -> int:
        """Get the red component (0-255)."""
        return self._image._get_pixel_value(self._x, self._y, 0)

    def get_green(self) -> int:
        """Get the green component (0-255)."""
        return self._image._get_pixel_value(self._x, self._y, 1)

    def get_blue(self) -> int:
        """Get the blue component (0-255)."""
        return self._image._get_pixel_value(self._x, self._y, 2)

    def get_alpha(self) -> int:
        """Get the alpha/opacity component (0-255, where 0 is transparent and 255 is opaque)."""
        return self._image._get_pixel_value(self._x, self._y, 3)

    def get_rgb(self) -> Tuple[int, int, int]:
        """Get RGB values as a tuple."""
        return (self.get_red(), self.get_green(), self.get_blue())

    def get_rgba(self) -> Tuple[int, int, int, int]:
        """Get RGBA values as a tuple."""
        return (self.get_red(), self.get_green(), self.get_blue(), self.get_alpha())

    def set_red(self, value: int) -> None:
        """Set the red component (0-255)."""
        self._image._set_pixel_value(self._x, self._y, 0, self._clamp(value))

    def set_green(self, value: int) -> None:
        """Set the green component (0-255)."""
        self._image._set_pixel_value(self._x, self._y, 1, self._clamp(value))

    def set_blue(self, value: int) -> None:
        """Set the blue component (0-255)."""
        self._image._set_pixel_value(self._x, self._y, 2, self._clamp(value))

    def set_alpha(self, value: int) -> None:
        """Set the alpha/opacity component (0-255, where 0 is transparent and 255 is opaque)."""
        self._image._set_pixel_value(self._x, self._y, 3, self._clamp(value))

    def set_rgb(self, red: int, green: int, blue: int) -> None:
        """Set RGB values (alpha unchanged)."""
        self.set_red(red)
        self.set_green(green)
        self.set_blue(blue)

    def set_rgba(self, red: int, green: int, blue: int, alpha: int) -> None:
        """Set all RGBA values at once."""
        self.set_red(red)
        self.set_green(green)
        self.set_blue(blue)
        self.set_alpha(alpha)

    def _clamp(self, value: int) -> int:
        """Clamp value to valid range 0-255."""
        return max(0, min(255, int(value)))

    def __repr__(self) -> str:
        return f"Pixel({self._x}, {self._y}, rgba={self.get_rgba()})"
