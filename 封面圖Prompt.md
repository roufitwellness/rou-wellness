# 文章封面圖 Prompt

網站文章封面要統一風格。每次請 Gemini 畫封面時，先貼「共同風格」，再接上那篇文章的「畫面內容」。
建議同時上傳 2～3 張網站上現有的封面當參考（例如 `cover-goblet-squat.jpg`、`cover-protein.jpg`、`cover-sleep.jpg`），風格會更一致。

## 共同風格（每次都貼）

```
Create a blog cover illustration in exactly the same style as the reference images.

Style: delicate hand-drawn illustration with thin, light brown pencil outlines and soft, transparent watercolor washes. Very muted, low-saturation palette: warm cream, sage green, dusty blue, soft beige, a touch of blush pink. Plain off-white / cream paper background with subtle watercolor texture and lots of empty space. One simple subject placed in the center, drawn fairly small (taking up about 40–60% of the image height), with a soft faint shadow underneath. Calm, clean, minimal and gentle mood. No text, no letters, no logo, no watermark, no frame. Not cartoon, not chibi, no thick outlines, no saturated colors, no busy background.

Character (when a person appears): a slim young East Asian woman with long dark brown hair in a high ponytail, natural soft facial features, wearing a light cream or sage sports bra and sage green or dusty blue leggings, barefoot. Same character in every cover.

Format: landscape, 1376 x 768 pixels (16:9).
```

## 各篇的畫面內容（接在共同風格後面）

**經前食慾（重畫）**
```
Scene: the woman sits cross-legged on a light blue yoga mat, wearing a soft cream cardigan over her sportswear, holding a small square of dark chocolate and looking at it thoughtfully with a slight smile. Beside the mat: a small cup of warm tea, a boiled egg on a little plate, and a small bowl of plain yogurt. A small desk calendar with a few days softly highlighted stands nearby.
```

**前彎摸不到地板？關鍵不只在腿後側**
```
Scene: side view of the woman standing on a light blue yoga mat, doing a gentle standing forward bend with knees slightly soft, hinging at the hips, her spine rounding smoothly and evenly from neck to lower back, fingertips reaching toward her shins. Relaxed neck. A rolled towel lies at the edge of the mat.
```

**抬手時肩膀喀喀響？常見的 3 種肩彈響原因**
```
Scene: upper-body side view of the woman standing tall, slowly raising one straight arm forward and up overhead, her other hand resting lightly on the front of the raised shoulder. Shoulders relaxed and down, calm expression. A few very faint curved motion lines along the arm's path.
```

**膝蓋退化就不能運動嗎？退化性關節炎的 4 個迷思**
```
Scene: the woman sits on a simple light wooden chair, doing a seated knee extension: one leg straightened forward, the other foot flat on the floor, hands resting on the edge of the seat, upright posture. A light blue yoga mat rolled up beside the chair and a glass of water on the floor.
```

**懷孕了還能運動嗎？孕期運動的 5 個身體變化與調整**
```
Scene: a pregnant woman (same character, visible round belly, wearing a soft sage maternity top and dusty blue leggings) in a gentle side-lying position on a light blue yoga mat, head resting on her arm, a small pillow supporting her belly, one hand resting softly on her belly, peaceful expression.
```

**減脂一定要戒澱粉嗎？認識抗性澱粉**
```
Scene (objects only, no person): on a light wooden table, a small ceramic bowl of white rice, a small glass food container with a lid holding a portion of cooled rice, two small boiled potatoes, a slightly green banana, and a little bowl of red beans and oats. Neatly arranged, simple.
```

**剛開始運動，要買補給品嗎？給新手的補給品指南**
```
Scene (objects only, no person): on a light wooden table, a plate with a boiled egg and a piece of tofu, a glass of soy milk, a small piece of grilled fish, and slightly behind them a plain unlabeled shaker bottle and a small plain jar with a scoop. The real foods are in front and bigger; the shaker and jar are smaller in the back.
```

## 小提醒

- 畫出來的人物如果跟其他封面差太多，再補一句：`Match the woman's face, hairstyle and outfit to the reference images.`
- 出現文字或浮水印，補一句：`Remove all text.`
- 圖片尺寸不對也沒關係，傳給 Claude 會自動調整。
