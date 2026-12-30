# Motion

Things move like objects with weight: quick to start, soft to land. Motion explains where something came from or went to. If it explains nothing, leave it out.

## Springs

| Name | Stiffness, damping | About | For |
|---|---|---|---|
| Standard | 300, 27 | 0.48s | Rows and cards that arrive, windows, moves inside a list |
| Lively | 420, 24 | 0.54s | Small things that answer: a tick, the palette, a button |
| Heavy | 190, 20 | 0.65s | Large things: a card that grows, the page after unlock |
| Calm | ease `cubic-bezier(.2,.8,.2,1)` | 0.22s | Fades, and every move when Calm motion is on |

In plain CSS, use `cubic-bezier(.2,1.3,.35,1)` over 0.4 to 0.5s for a press or a lift, and `cubic-bezier(.2,.8,.2,1)` for a fade or a slide.

## Rules

- **Pressing** shrinks a button to 97.5% and a small icon to 86%, in 0.08s.
- **Pointing** lifts a button 1px, a card 3 to 5px and a wallet card 14px. A soft light follows the pointer.
- **Rows arrive** one after the other, 13 to 30ms apart. Stop adding delay after about ten.
- **A card that opens** grows from where it was. Do not fade it out and in.
- **Codes** change dot by dot, 22ms apart. The digits behind never flash.
- **Theme** cross-fades in 0.45s, while the sky turns through dusk.

## The painting

- Clouds, sea, beam and gulls move slowly, and only where the painting can be seen. On work pages it rests.
- Draw one sharp picture per frame. Never mix two shifted copies: that looks like motion blur and makes people uneasy.
- Parallax follows the pointer by a few pixels: 3 for the sky, 9 for the island, 4 to 17 for the sea.

## Calm motion

One switch in Settings, remembered on the device. It stops the sea, clouds, beam, rain, lightning, gulls and parallax, and uses the calm move everywhere. When the device asks for less motion, do the same without being asked.
