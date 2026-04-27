# CS1 Media Library

A Python library for working with images in your introductory computer science course.

## Table of Contents

1. [Getting Started](#getting-started)
2. [Understanding Images](#understanding-images)
3. [Loading an Image](#loading-an-image)
4. [Displaying an Image](#displaying-an-image)
5. [Working with Pixels](#working-with-pixels)
6. [Looping Through Pixels](#looping-through-pixels)
7. [Saving Your Work](#saving-your-work)
8. [Complete Examples](#complete-examples)
9. [Reference](#reference)
10. [Troubleshooting](#troubleshooting)

---

## Getting Started

### What is a Library?

A **library** is a collection of pre-written code that you can use in your programs. Instead of writing everything from scratch, you can use tools that others have created.

The `cs1` library provides tools for working with images. To use it, you need to **import** it into your program.

### Importing the Library

At the top of your Python file, add this line:

```python
from cs1 import Image, SampleImage
```

**What does this mean?**

- `from cs1` — Look inside the cs1 library
- `import Image, SampleImage` — Get the `Image` and `SampleImage` tools

You must include this line **before** using any cs1 features. It only needs to appear once, at the top of your file.

> **Learn more about imports:** [Python Import System](https://docs.python.org/3/tutorial/modules.html)

---

## Understanding Images

### What is a Digital Image?

A digital image is a grid of tiny colored squares called **pixels**. Each pixel has a single color.

```
┌───┬───┬───┬───┐
│ • │ • │ • │ • │   Each • is one pixel
├───┼───┼───┼───┤
│ • │ • │ • │ • │   This image is 4 pixels wide
├───┼───┼───┼───┤   and 3 pixels tall
│ • │ • │ • │ • │
└───┴───┴───┴───┘
```

A typical photo might be 1920 × 1080 pixels — that's over 2 million pixels!

### How Computers Represent Color

Each pixel's color is described using four numbers, each ranging from **0 to 255**:

| Component | What it controls | 0 means | 255 means |
|-----------|------------------|---------|-----------|
| **Red** | Amount of red | No red | Maximum red |
| **Green** | Amount of green | No green | Maximum green |
| **Blue** | Amount of blue | No blue | Maximum blue |
| **Alpha** | Transparency | Fully transparent | Fully opaque (solid) |

**Examples:**

| Color | Red | Green | Blue |
|-------|-----|-------|------|
| Red | 255 | 0 | 0 |
| Green | 0 | 255 | 0 |
| Blue | 0 | 0 | 255 |
| White | 255 | 255 | 255 |
| Black | 0 | 0 | 0 |
| Yellow | 255 | 255 | 0 |
| Gray | 128 | 128 | 128 |

> **Learn more about RGB color:** [RGB Color Model (Wikipedia)](https://en.wikipedia.org/wiki/RGB_color_model)

### Coordinate System

Pixels are located using **(x, y)** coordinates:

- **x** — How far right (starts at 0 on the left edge)
- **y** — How far down (starts at 0 on the top edge)

```
        x →
      0   1   2   3
    ┌───┬───┬───┬───┐
  0 │   │   │   │   │
y   ├───┼───┼───┼───┤
↓ 1 │   │ ★ │   │   │  ★ is at position (1, 1)
    ├───┼───┼───┼───┤
  2 │   │   │   │   │
    └───┴───┴───┴───┘
```

**Important:** Unlike math class, **y increases downward**, not upward.

---

## Loading an Image

Before you can work with an image, you must load it into your program.

### Loading from a File

If you have an image file (like `photo.jpg`) in your project folder:

```python
from cs1 import Image

img = Image("photo.jpg")
```

**Line-by-line explanation:**

1. `from cs1 import Image` — Get the Image tool from the cs1 library
2. `img = Image("photo.jpg")` — Load the file and store it in a variable called `img`

**What is a variable?** A variable is a name that refers to a value. Here, `img` is a name that refers to your loaded image. You can choose any name you like (e.g., `my_photo`, `picture`, `beach_image`).

> **Learn more about variables:** [Python Variables](https://docs.python.org/3/tutorial/introduction.html#numbers)

### Supported File Types

The library supports common image formats:

- `.jpg` or `.jpeg` — Photos (small file size, no transparency)
- `.png` — Graphics with transparency
- `.gif` — Simple graphics (first frame only)
- `.bmp` — Uncompressed images

### Loading a Sample Image

The library includes sample images for practice:

```python
from cs1 import Image, SampleImage

img = Image.sample(SampleImage.BEACH)
```

**Available samples:**

| Name | Description |
|------|-------------|
| `SampleImage.BEACH` | Beach scene |
| `SampleImage.CAT` | Cat photo |
| `SampleImage.CITY` | City skyline |

### Common Errors When Loading

**FileNotFoundError:** The file doesn't exist or the name is misspelled.

```
FileNotFoundError: [Errno 2] No such file or directory: 'photo.jpg'
```

**How to fix:**
- Check that the file is in the same folder as your Python file
- Check the spelling, including capitalization (`Photo.jpg` is different from `photo.jpg`)
- Include the file extension (`.jpg`, `.png`, etc.)

---

## Displaying an Image

After loading an image, you can display it in VSCode's Media Viewer.

### The show() Method

```python
from cs1 import Image

img = Image("photo.jpg")
img.show()
```

**What is a method?** A method is an action you can perform on something. The `.show()` method tells the image to display itself. Methods are called using a dot (`.`) followed by the method name and parentheses.

> **Learn more about methods:** [Python Methods](https://docs.python.org/3/tutorial/classes.html#method-objects)

### Adding a Title

You can give your displayed image a title:

```python
img.show("My Vacation Photo")
```

The text inside the parentheses (called an **argument**) becomes the title.

### Where Does the Image Appear?

The image appears in the **CS1 Media Viewer** panel in VSCode. If you don't see it:

1. Open the Command Palette (Ctrl+Shift+P on Windows/Linux, Cmd+Shift+P on Mac)
2. Type "CS1: Show Media Viewer"
3. Press Enter

---

## Working with Pixels

You can examine and change individual pixels in an image.

### Getting a Pixel

Use the `get_pixel()` method with x and y coordinates:

```python
from cs1 import Image

img = Image("photo.jpg")
pixel = img.get_pixel(100, 50)
```

This gets the pixel at position x=100, y=50 and stores it in a variable called `pixel`.

### Reading Pixel Colors

Once you have a pixel, you can read its color values:

```python
pixel = img.get_pixel(100, 50)

red_amount = pixel.get_red()      # Returns a number 0-255
green_amount = pixel.get_green()  # Returns a number 0-255
blue_amount = pixel.get_blue()    # Returns a number 0-255
alpha_amount = pixel.get_alpha()  # Returns a number 0-255
```

**What does "returns" mean?** When a method "returns" a value, it gives you back information you can use. Here, `pixel.get_red()` gives you a number representing the amount of red.

> **Learn more about return values:** [Python Return Statement](https://docs.python.org/3/tutorial/controlflow.html#defining-functions)

### Getting All Colors at Once

You can get multiple values at once using **tuple unpacking**:

```python
pixel = img.get_pixel(100, 50)

r, g, b = pixel.get_rgb()       # Get red, green, blue
r, g, b, a = pixel.get_rgba()   # Get red, green, blue, alpha
```

**What is a tuple?** A tuple is a group of values. `get_rgb()` returns three values grouped together: `(red, green, blue)`. The line `r, g, b = pixel.get_rgb()` takes those three values and puts them into three separate variables.

> **Learn more about tuples:** [Python Tuples](https://docs.python.org/3/tutorial/datastructures.html#tuples-and-sequences)

### Changing Pixel Colors

You can modify a pixel's color:

```python
pixel = img.get_pixel(100, 50)

pixel.set_red(255)      # Set red to maximum
pixel.set_green(0)      # Set green to zero
pixel.set_blue(0)       # Set blue to zero
pixel.set_alpha(255)    # Set fully opaque
```

Or set all values at once:

```python
pixel.set_rgb(255, 0, 0)         # Set to red
pixel.set_rgba(255, 0, 0, 255)   # Set to red, fully opaque
```

**Important:** Changes to pixels directly modify the image. There is no "undo" — if you want to keep the original, make a copy first (see [Copying Images](#copying-images)).

### Pixel Position

Each pixel knows its location:

```python
pixel = img.get_pixel(100, 50)

print(pixel.x)  # Prints: 100
print(pixel.y)  # Prints: 50
```

---

## Looping Through Pixels

The most powerful feature of this library is the ability to process every pixel in an image using a **for loop**.

### What is a For Loop?

A for loop repeats code for each item in a collection. When you loop through an image, the loop runs once for each pixel.

> **Learn more about for loops:** [Python For Loops](https://docs.python.org/3/tutorial/controlflow.html#for-statements)

### Basic Pixel Loop

```python
from cs1 import Image

img = Image("photo.jpg")

for pixel in img:
    # This code runs once for EACH pixel
    # The variable 'pixel' refers to a different pixel each time
    r, g, b = pixel.get_rgb()
    print(f"Pixel at ({pixel.x}, {pixel.y}) has color ({r}, {g}, {b})")

img.show()
```

**Line-by-line explanation:**

1. `for pixel in img:` — Start a loop. Each time through, `pixel` will be a different pixel from the image.
2. The indented lines run for every pixel
3. After the loop finishes, `img.show()` displays the result

### How Many Times Does the Loop Run?

The loop runs once per pixel. For a 100×100 image, that's 10,000 times. For a 1920×1080 image, that's over 2 million times!

### Example: Make an Image Darker

```python
from cs1 import Image

img = Image("photo.jpg")

for pixel in img:
    r, g, b = pixel.get_rgb()

    # Divide each color by 2 to make it darker
    # The // operator divides and rounds down to a whole number
    pixel.set_rgb(r // 2, g // 2, b // 2)

img.show("Darker Image")
```

> **Learn more about operators:** [Python Operators](https://docs.python.org/3/tutorial/introduction.html#numbers)

---

## Saving Your Work

After modifying an image, you can save it to a file.

### The save() Method

```python
from cs1 import Image

img = Image("photo.jpg")

# ... modify the image ...

img.save("modified_photo.jpg")
```

### File Format Notes

- **JPEG (.jpg):** Does not support transparency. If your image has transparent areas, they will become white.
- **PNG (.png):** Supports transparency. Use this format if your image has transparent areas.

### Copying Images

If you want to keep the original image unchanged, make a copy first:

```python
from cs1 import Image

original = Image("photo.jpg")
modified = original.copy()  # Create a separate copy

for pixel in modified:
    # Changes only affect 'modified', not 'original'
    r, g, b = pixel.get_rgb()
    pixel.set_rgb(r // 2, g // 2, b // 2)

original.show("Original")
modified.show("Modified")
```

---

## Complete Examples

### Example 1: Convert to Grayscale

Grayscale images have no color — each pixel is a shade of gray. To convert a color pixel to gray, we average its red, green, and blue values.

```python
from cs1 import Image, SampleImage

# Load a sample image
img = Image.sample(SampleImage.BEACH)

# Process every pixel
for pixel in img:
    # Get the current color
    r, g, b = pixel.get_rgb()

    # Calculate the average (this becomes the gray value)
    # We use // for integer division (no decimal places)
    gray = (r + g + b) // 3

    # Set all three color channels to the same value
    # When R, G, and B are equal, the result is gray
    pixel.set_rgb(gray, gray, gray)

# Display the result
img.show("Grayscale Image")
```

### Example 2: Invert Colors (Negative)

To invert colors, we subtract each color value from 255. This creates a "negative" effect like old film negatives.

```python
from cs1 import Image

img = Image("photo.jpg")

for pixel in img:
    r, g, b = pixel.get_rgb()

    # Subtract from 255 to invert
    # If r was 255 (bright), it becomes 0 (dark)
    # If r was 0 (dark), it becomes 255 (bright)
    pixel.set_rgb(255 - r, 255 - g, 255 - b)

img.show("Inverted Colors")
```

### Example 3: Remove Red

Set the red channel to zero, keeping green and blue unchanged.

```python
from cs1 import Image

img = Image("photo.jpg")

for pixel in img:
    r, g, b = pixel.get_rgb()

    # Set red to 0, keep green and blue the same
    pixel.set_rgb(0, g, b)

img.show("No Red")
```

### Example 4: Increase Brightness

Add to each color value, but don't exceed 255.

```python
from cs1 import Image

img = Image("photo.jpg")

brightness_increase = 50

for pixel in img:
    r, g, b = pixel.get_rgb()

    # Add brightness, but cap at 255 using min()
    # min(a, b) returns the smaller of two values
    new_r = min(255, r + brightness_increase)
    new_g = min(255, g + brightness_increase)
    new_b = min(255, b + brightness_increase)

    pixel.set_rgb(new_r, new_g, new_b)

img.show("Brighter Image")
```

> **Learn more about min/max:** [Python Built-in Functions](https://docs.python.org/3/library/functions.html#min)

---

## Reference

### Image Class

| Method | Description | Example |
|--------|-------------|---------|
| `Image(path)` | Load an image from a file | `img = Image("photo.jpg")` |
| `Image.sample(sample)` | Load a built-in sample image | `img = Image.sample(SampleImage.BEACH)` |
| `.width` | Image width in pixels (read-only) | `w = img.width` |
| `.height` | Image height in pixels (read-only) | `h = img.height` |
| `.get_pixel(x, y)` | Get the pixel at position (x, y) | `p = img.get_pixel(10, 20)` |
| `.show()` | Display in Media Viewer | `img.show()` |
| `.show(title)` | Display with a title | `img.show("My Image")` |
| `.save(path)` | Save to a file | `img.save("output.png")` |
| `.copy()` | Create a copy of the image | `img2 = img.copy()` |

### Pixel Class

| Method | Description | Returns |
|--------|-------------|---------|
| `.x` | X coordinate of this pixel | Integer |
| `.y` | Y coordinate of this pixel | Integer |
| `.get_red()` | Get red value | Integer (0-255) |
| `.get_green()` | Get green value | Integer (0-255) |
| `.get_blue()` | Get blue value | Integer (0-255) |
| `.get_alpha()` | Get alpha (transparency) value | Integer (0-255) |
| `.get_rgb()` | Get all color values | Tuple (r, g, b) |
| `.get_rgba()` | Get all values including alpha | Tuple (r, g, b, a) |
| `.set_red(value)` | Set red value (0-255) | None |
| `.set_green(value)` | Set green value (0-255) | None |
| `.set_blue(value)` | Set blue value (0-255) | None |
| `.set_alpha(value)` | Set alpha value (0-255) | None |
| `.set_rgb(r, g, b)` | Set red, green, blue | None |
| `.set_rgba(r, g, b, a)` | Set all values | None |

### SampleImage Enum

| Value | Description |
|-------|-------------|
| `SampleImage.BEACH` | Beach scene |
| `SampleImage.CAT` | Cat photo |
| `SampleImage.CITY` | City skyline |

---

## Troubleshooting

### "ModuleNotFoundError: No module named 'cs1'"

The cs1 library is not installed. This should happen automatically when using the CS1 Assistant extension. Try:

1. Close and reopen VSCode
2. Run any Python file to trigger environment setup
3. If the problem persists, contact your instructor

### "FileNotFoundError: No such file or directory"

The image file wasn't found. Check:

- Is the file in the same folder as your Python file?
- Is the filename spelled correctly (including capitalization)?
- Did you include the file extension (`.jpg`, `.png`, etc.)?

### Image appears black or wrong colors

- Make sure you're calling `img.show()` **after** modifying pixels
- Check that your color calculations stay within 0-255
- Values below 0 become 0; values above 255 become 255

### Changes aren't showing

- Did you call `img.show()` after making changes?
- Are you modifying a copy instead of the original? (Or vice versa?)
- Is the Media Viewer panel open?

### Code is running slowly

Processing every pixel takes time. A 1000×1000 image has 1,000,000 pixels. Tips:

- Start with smaller images for testing
- Avoid calling `print()` inside the pixel loop (printing is slow)
- Sample images are sized appropriately for learning

---

## Getting Help

- **VSCode Command:** Open the Command Palette and type "CS1" to see available commands
- **Python Documentation:** [docs.python.org](https://docs.python.org/3/)
- **Your Instructor:** Reach out during office hours or via your course's help system
