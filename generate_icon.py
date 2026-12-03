#!/usr/bin/env python3
from PIL import Image, ImageDraw
import math

# Create image with dark background
size = 512
img = Image.new('RGB', (size, size), color='#0B0F14')
draw = ImageDraw.Draw(img, 'RGBA')

# Colors
green = (16, 185, 129, 255)
dark_green = (5, 150, 105, 255)
white = (255, 255, 255, 255)
black = (0, 0, 0, 255)
dark_iris = (10, 46, 31, 255)

# Center
cx, cy = size // 2, size // 2

# Draw top eyelid (curved line)
points_top = []
for i in range(0, 101):
    t = i / 100
    x = 50 + t * 412  # from x=50 to x=462
    # Quadratic bezier curve: P(t) = (1-t)²P0 + 2(1-t)tP1 + t²P2
    y = (1-t)**2 * 256 + 2*(1-t)*t * 100 + t**2 * 256
    points_top.append((x, y))

# Draw bottom eyelid (curved line)
points_bottom = []
for i in range(0, 101):
    t = i / 100
    x = 50 + t * 412
    y = (1-t)**2 * 256 + 2*(1-t)*t * 410 + t**2 * 256
    points_bottom.append((x, y))

# Draw eyelid curves with green color and thick stroke
draw.line(points_top, fill=green, width=24)
draw.line(points_bottom, fill=green, width=24)

# Draw white of eye (ellipse)
eye_left = cx - 112
eye_top = cy - 80
eye_right = cx + 112
eye_bottom = cy + 80
draw.ellipse([eye_left, eye_top, eye_right, eye_bottom], fill=white)

# Draw dark iris background circle
iris_radius = 65
iris_left = cx - iris_radius
iris_top = cy - 65
iris_right = cx + iris_radius
iris_bottom = cy + 65
draw.ellipse([iris_left, iris_top, iris_right, iris_bottom], fill=dark_iris)

# Draw green iris
draw.ellipse([iris_left, iris_top, iris_right, iris_bottom], fill=green)

# Draw pupil (black circle)
pupil_radius = 35
pupil_left = cx - pupil_radius
pupil_top = cy - 40
pupil_right = cx + pupil_radius
pupil_bottom = cy + 40
draw.ellipse([pupil_left, pupil_top, pupil_right, pupil_bottom], fill=black)

# Draw light reflection on pupil
reflection_x = cx - 15
reflection_y = cy - 20
reflection_size = 15
draw.ellipse(
    [reflection_x - reflection_size, reflection_y - reflection_size,
     reflection_x + reflection_size, reflection_y + reflection_size],
    fill=(255, 255, 255, 180)
)

# Draw arrow pointing right (green with glow effect)
arrow_start_x = cx + 150
arrow_start_y = cy - 50
arrow_end_x = cx + 220
arrow_end_y = cy
arrow_tip_x = cx + 220
arrow_tip_y = cy + 50

# Arrow line
draw.line([(arrow_start_x, arrow_start_y), (arrow_end_x, arrow_end_y), (arrow_tip_x, arrow_tip_y)], 
          fill=green, width=18)

# Arrow head
draw.polygon([(arrow_tip_x, arrow_tip_y), 
              (arrow_tip_x - 30, arrow_tip_y - 20),
              (arrow_tip_x - 30, arrow_tip_y + 20)], 
             fill=green)

# Save image
output_path = 'public/watchthis.png'
img.save(output_path)
print(f"✅ watchthis.png created at {output_path}")

# Also create favicon.ico version
img_ico = img.copy()
img_ico = img_ico.resize((64, 64), Image.Resampling.LANCZOS)
img_ico.save('public/favicon.png')
print(f"✅ favicon.png created")
