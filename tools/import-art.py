#!/usr/bin/env python3
"""ChatGPT가 만든 캐릭터 그림을 게임용으로 바꾼다.
- 시트(여러 캐릭터)는 캐릭터마다 잘라 내고, 낱장은 여백을 잘라 낸다.
- 배경이 투명하지 않으면 테두리에서 이어진 흰 배경을 지운다.
- assets/img/... 에 WebP로 저장하고 js/art.js를 다시 만든다.

사용: python3 tools/import-art.py plan.json
plan.json: {"src": "원본 폴더", "items": [{"file": "sheet1.png", "grid": [4,3], "names": [["avatar","🐰","rabbit"], ...]},
                                          {"file": "boss01.png", "names": [["boss","1","boss01"]]}]}
"""
import json, os, sys
from collections import deque
from PIL import Image, ImageFilter
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SIZES = {'avatar': 256, 'foe': 256, 'boss': 384, 'guide': 256}
DIRS = {'avatar': 'av', 'foe': 'foe', 'boss': 'boss', 'guide': 'guide'}


def to_rgba_with_alpha(im):
    im = im.convert('RGBA')
    a = np.array(im)
    alpha = a[:, :, 3]
    if (alpha < 250).mean() > 0.05:  # 이미 투명 배경
        return im
    rgb = a[:, :, :3].astype(int)
    h, w = alpha.shape
    # 테두리 색(대부분 흰색)과 비슷하고 테두리에서 이어진 칸을 배경으로
    border = np.concatenate([rgb[0], rgb[-1], rgb[:, 0], rgb[:, -1]])
    bg = np.median(border, axis=0)
    diff = np.abs(rgb - bg).sum(axis=2)
    near = diff < 60
    mask = np.zeros((h, w), bool)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if near[y, x] and not mask[y, x]: mask[y, x] = True; q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if near[y, x] and not mask[y, x]: mask[y, x] = True; q.append((y, x))
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            yy, xx = y + dy, x + dx
            if 0 <= yy < h and 0 <= xx < w and near[yy, xx] and not mask[yy, xx]:
                mask[yy, xx] = True; q.append((yy, xx))
    alpha = np.where(mask, 0, 255).astype(np.uint8)
    am = Image.fromarray(alpha).filter(ImageFilter.GaussianBlur(0.8))
    a[:, :, 3] = np.array(am)
    return Image.fromarray(a)


def components(alpha, min_frac=0.004):
    h, w = alpha.shape
    fg = alpha > 40
    # 작게 축소해서 빠르게 덩어리 찾기
    s = 4
    small = fg[::s, ::s]
    sh, sw = small.shape
    lab = np.zeros((sh, sw), int); n = 0; boxes = []
    for y in range(sh):
        for x in range(sw):
            if small[y, x] and not lab[y, x]:
                n += 1; lab[y, x] = n; q = deque([(y, x)]); y0 = y1 = y; x0 = x1 = x; cnt = 0
                while q:
                    cy, cx = q.popleft(); cnt += 1
                    y0, y1, x0, x1 = min(y0, cy), max(y1, cy), min(x0, cx), max(x1, cx)
                    for dy in (-1, 0, 1):
                        for dx in (-1, 0, 1):
                            yy, xx = cy + dy, cx + dx
                            if 0 <= yy < sh and 0 <= xx < sw and small[yy, xx] and not lab[yy, xx]:
                                lab[yy, xx] = n; q.append((yy, xx))
                boxes.append([x0 * s, y0 * s, (x1 + 1) * s, (y1 + 1) * s, cnt])
    total = sh * sw
    big = [b for b in boxes if b[4] / total >= min_frac]
    small_ = [b for b in boxes if b[4] / total < min_frac and b[4] > 3]
    # 작은 조각(반짝이 등)은 가장 가까운 큰 덩어리에 합친다
    for b in small_:
        cx, cy = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2
        best, bd = None, 1e9
        for B in big:
            dx = max(B[0] - cx, 0, cx - B[2]); dy = max(B[1] - cy, 0, cy - B[3]); d = (dx * dx + dy * dy) ** .5
            if d < bd: bd, best = d, B
        if best is not None and bd < 0.06 * max(h, w):
            best[0], best[1], best[2], best[3] = min(best[0], b[0]), min(best[1], b[1]), max(best[2], b[2]), max(best[3], b[3])
    return big


def grid_order(boxes, cols, rows, W, H):
    # 칸 중심에 가장 가까운 덩어리를 칸마다 고른다
    out = []
    used = set()
    cw, ch = W / cols, H / rows
    for r in range(rows):
        for c in range(cols):
            cx, cy = (c + .5) * cw, (r + .5) * ch
            best, bd = None, 1e18
            for i, b in enumerate(boxes):
                if i in used: continue
                bx, by = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2
                d = (bx - cx) ** 2 + (by - cy) ** 2
                if d < bd: bd, best = d, i
            if best is None: out.append(None); continue
            used.add(best); out.append(boxes[best])
    return out


def save(im, kind, slug):
    size = SIZES[kind]
    bb = im.getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox()
    if bb: im = im.crop(bb)
    w, h = im.size
    side = max(w, h)
    canvas = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    canvas.paste(im, ((side - w) // 2, side - h if kind != 'boss' else (side - h) // 2), im)
    canvas = canvas.resize((size, size), Image.LANCZOS)
    rel = f'assets/img/{DIRS[kind]}/{slug}.webp'
    os.makedirs(os.path.join(ROOT, os.path.dirname(rel)), exist_ok=True)
    canvas.save(os.path.join(ROOT, rel), 'WEBP', quality=86, method=6)
    return rel


def main():
    plan = json.load(open(sys.argv[1], encoding='utf-8'))
    art_path = os.path.join(ROOT, 'js', 'art.js')
    art = {'avatar': {}, 'foe': {}, 'boss': {}, 'guide': {}}
    if os.path.exists(art_path) and '--fresh' not in sys.argv:
        txt = open(art_path, encoding='utf-8').read()
        s = txt.index('{', txt.index('ART')); art.update(json.loads(txt[s:txt.rindex('}') + 1]))
    for item in plan['items']:
        src = os.path.join(plan['src'], item['file'])
        if not os.path.exists(src): print('없음:', item['file']); continue
        im = to_rgba_with_alpha(Image.open(src))
        names = item['names']
        if 'grid' in item and item.get('cell'):
            # 칸 단위로 자르기: 반짝이·물보라처럼 떨어진 조각까지 그 칸에 있는 건 모두 포함
            # (조각마다 무게중심이 있는 칸으로 보내고, 그 칸의 조각만 남긴 그림을 만든다 → 칸 경계를 넘어도 안 잘림)
            from scipy import ndimage
            cols, rows = item['grid']
            cw, ch = im.width / cols, im.height / rows
            arr = np.array(im)
            # 진한 부분(알파>160)으로 조각을 나눈다. 시트 전체에 옅은 빛 번짐이 깔려 있어도 캐릭터끼리 안 붙게.
            lab, n = ndimage.label(arr[:, :, 3] > 160, structure=np.ones((3, 3)))
            cents = ndimage.center_of_mass(np.ones_like(lab), lab, range(1, n + 1))
            cell_of = np.zeros(n + 1, int) - 1
            for i, (cy, cx) in enumerate(cents, 1):
                cell_of[i] = min(rows - 1, int(cy // ch)) * cols + min(cols - 1, int(cx // cw))
            pieces = []
            for k in range(cols * rows):
                core = np.isin(lab, np.where(cell_of == k)[0])
                if not core.any(): pieces.append(None); continue
                # 가장자리(부드러운 테두리·은은한 빛)는 진한 부분 근처 12px만 살리고, 멀리 깔린 번짐은 버린다
                al = arr[:, :, 3]
                keep = (ndimage.binary_dilation(core, iterations=3) & (al > 0)) | (ndimage.binary_dilation(core, iterations=12) & (al > 110))
                part = arr.copy(); part[~keep, 3] = 0
                ys, xs = np.where(keep)
                pieces.append(Image.fromarray(part).crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)))
            print(f"{item['file']}: 칸 단위 {cols}x{rows}, 조각 {n}개")
        elif 'grid' in item:
            cols, rows = item['grid']
            boxes = components(np.array(im.getchannel('A')))
            ordered = grid_order(boxes, cols, rows, *im.size)
            pieces = []
            for b in ordered:
                if b is None: pieces.append(None); continue
                pad = 6
                pieces.append(im.crop((max(0, b[0] - pad), max(0, b[1] - pad), min(im.width, b[2] + pad), min(im.height, b[3] + pad))))
            print(f"{item['file']}: 덩어리 {len(boxes)}개, 칸 {cols}x{rows}")
        else:
            pieces = [im]
        for (kind, key, slug), piece in zip(names, pieces):
            if piece is None or kind is None: continue
            rel = save(piece, kind, slug)
            art[kind][key] = rel
            print('  ', kind, key, '→', rel)
    body = json.dumps(art, ensure_ascii=False, indent=2)
    open(art_path, 'w', encoding='utf-8').write(
        '// 캐릭터 그림 목록 (그림이 없으면 이모지로 보여 준다)\n// tools/import-art.py가 이 파일을 다시 만든다.\nexport const ART = ' + body + ';\n')
    print('art.js 저장')


if __name__ == '__main__':
    main()
