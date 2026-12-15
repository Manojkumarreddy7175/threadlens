export function drawLens(canvas) {
  const ctx = canvas.getContext("2d");
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  ctx.clearRect(0, 0, 390, 275);
  const ink = "#172548",
    blue = "#304ee8";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  function shape(path, fill, stroke = ink, width = 3) {
    const p = new Path2D(path);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill(p);
    }
    if (stroke) {
      ctx.lineWidth = width;
      ctx.strokeStyle = stroke;
      ctx.stroke(p);
    }
  }
  function circle(x, y, r, fill, stroke, width = 3) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.stroke();
    }
  }
  for (let x = 28; x < 356; x += 12)
    for (let y = 18; y < 258; y += 12) {
      if (((x - 190) / 165) ** 2 + ((y - 136) / 121) ** 2 < 1)
        circle(x, y, 1, "#bfcaf3");
    }
  ctx.save();
  ctx.translate(266, 24);
  ctx.rotate(0.14);
  shape(
    "M0 12 Q0 0 14 0 H92 Q106 0 106 14 V53 Q106 67 92 67 H72 L53 83 L54 67 H12 Q0 67 0 53Z",
    "#fff",
  );
  shape("M19 22 H84 M19 34 H66 M19 46 H75", null, blue, 4);
  ctx.restore();
  ctx.save();
  ctx.translate(20, 102);
  ctx.rotate(-0.16);
  shape(
    "M0 15 Q0 0 16 0 H116 V80 H40 L21 97 L22 80 H15 Q0 80 0 65Z",
    "#ffda76",
  );
  for (let x = 24; x < 85; x += 19) circle(x, 40, 4.5, ink);
  ctx.restore();
  shape(
    "M219 166 L245 150 L337 226 Q349 237 338 249 L329 258 Q318 268 307 257Z",
    ink,
  );
  shape(
    "M232 171 L250 156 L339 231 Q345 237 337 244 L328 251 Q322 256 315 250Z",
    blue,
  );
  shape("M262 175 L325 229", null, "#a5bbff", 4);
  circle(181, 123, 95, ink);
  circle(185, 118, 94, blue, ink);
  circle(185, 118, 78, "#edf2ff", ink);
  shape("M129 81 Q143 59 165 55", null, "white", 8);
  ctx.save();
  ctx.translate(186, 118);
  ctx.rotate(-0.12);
  shape(
    "M-55 -21 Q-55 -41 -34 -41 H32 Q55 -41 55 -19 V16 Q55 37 33 37 H3 L-23 54 L-21 37 H-34 Q-55 37 -55 16Z",
    "white",
  );
  for (const x of [-17, 17]) {
    ctx.beginPath();
    ctx.ellipse(x, -9, 4, 8, 0, 0, Math.PI * 2);
    ctx.fillStyle = ink;
    ctx.fill();
  }
  shape("M-16 10 Q0 27 16 10", null, ink, 4);
  ctx.restore();
  shape(
    "M62 16 Q65 39 84 42 Q65 45 62 67 Q58 46 39 42 Q58 39 62 16Z",
    "#ffda76",
  );
  shape(
    "M105 208 Q107 227 124 229 Q108 232 105 250 Q102 232 86 229 Q102 226 105 208Z",
    blue,
    blue,
  );
  shape("M305 147 L326 140 M306 158 L335 162 M300 169 L316 182", null, ink, 3);
}
