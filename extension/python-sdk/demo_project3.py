"""Demo script for Project 3: Image Manipulation
Run this to see the CS1 SDK in action for documentation screenshots.
"""

from cs1 import Image, SampleImage


# --- Part 1: remove_red ---
def remove_red(img):
    """Remove all red from an image."""
    result = img.copy()
    for y in range(result.height):
        for x in range(result.width):
            pixel = result.get_pixel(x, y)
            pixel.set_red(0)
    return result


# --- Part 2: swap_red_blue ---
def swap_red_blue(img):
    """Swap the red and blue channels of each pixel."""
    result = img.copy()
    for y in range(result.height):
        for x in range(result.width):
            pixel = result.get_pixel(x, y)
            r = pixel.get_red()
            b = pixel.get_blue()
            pixel.set_red(b)
            pixel.set_blue(r)
    return result


# --- Part 3: apply_to_row ---
def apply_to_row(img, row_num, transform_func):
    """Apply a transform function to each pixel in a row."""
    if row_num < 0 or row_num >= img.height:
        return
    for x in range(img.width):
        pixel = img.get_pixel(x, row_num)
        r, g, b = pixel.get_red(), pixel.get_green(), pixel.get_blue()
        new_r, new_g, new_b = transform_func(r, g, b)
        pixel.set_red(new_r)
        pixel.set_green(new_g)
        pixel.set_blue(new_b)


# --- Part 4: image_map ---
def image_map(img, transform_func):
    """Apply a transform function to every pixel in the image."""
    result = img.copy()
    for y in range(result.height):
        apply_to_row(result, y, transform_func)
    return result


# --- Part 5: map functions using image_map ---
def map_remove_red(img):
    """Remove red using image_map."""
    def zero_red(r, g, b):
        return (0, g, b)
    return image_map(img, zero_red)


def map_swap_red_blue(img):
    """Swap red and blue using image_map."""
    def swap(r, g, b):
        return (b, g, r)
    return image_map(img, swap)


def map_grayscale(img):
    """Convert to grayscale using image_map."""
    def to_gray(r, g, b):
        avg = (r + g + b) // 3
        return (avg, avg, avg)
    return image_map(img, to_gray)


# --- Demo ---
if __name__ == "__main__":
    img = Image.sample(SampleImage.BEACH)
    print(f"Loaded image: {img.width}x{img.height}")

    # Show original
    img.show()
    gray = map_grayscale(img)
    gray.show()

    swapped = map_swap_red_blue(img)
    swapped.show()