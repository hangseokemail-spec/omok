// 규칙을 그림 세 칸으로 보여 주는 카드(보스 규칙, 마법 오목)
const C = 30;
const stone = (x, y, w) => `<circle cx="${x * C + 15}" cy="${y * C + 15}" r="12.5" fill="${w ? '#fffdf8' : '#3a3135'}" stroke="#6b5545" stroke-width="1.5"/><ellipse cx="${x * C + 11}" cy="${y * C + 10}" rx="3.5" ry="2.2" fill="#fff" opacity=".55"/>`;
const at = (x, y, s) => `<g transform="translate(${x * C + 15} ${y * C + 15})">${s}</g>`;
export const ICON = {
  acorn: '<path d="M-8-2Q-8 9 0 12 8 9 8-2Z" fill="#d18a3f" stroke="#5b3414" stroke-width="2"/><ellipse cy="-4" rx="10.5" ry="5.5" fill="#7c4a20" stroke="#5b3414" stroke-width="2"/><path d="M0-9l1.5-4" stroke="#5b3414" stroke-width="2.5" stroke-linecap="round"/>',
  jelly: '<rect x="-12" y="-12" width="24" height="24" rx="5" fill="#ff9dbd" stroke="#c9446f" stroke-width="2"/><path d="M-6 0H6M1.5-4.5 6 0 1.5 4.5" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
  ice: '<rect x="-12" y="-12" width="24" height="24" rx="4" fill="#b2e4ff" stroke="#4a9cc2" stroke-width="2"/><path d="M-7-1-1-7" stroke="#fff" stroke-width="3" stroke-linecap="round"/>',
  shield: '<circle r="14" fill="none" stroke="#2f9e6b" stroke-width="3" stroke-dasharray="6 3"/>',
  wind: '<path d="M-9-4H4a4 4 0 1 0-4-4M-9 2H9M-9 8H2a3.5 3.5 0 1 1-3.5 3.5" fill="none" stroke="#3a86b8" stroke-width="2.8" stroke-linecap="round"/>',
};
const ink = '<rect x="2" y="2" width="86" height="86" rx="20" fill="#3b2f5c"/><text x="45" y="59" text-anchor="middle" font-size="40" fill="#fff" font-family="Jua,sans-serif">?</text>';
const ghost = '<circle r="13" fill="rgba(120,65,20,.25)" stroke="#965014" stroke-width="2.5" stroke-dasharray="5 4"/>';
const CARDS = {
  acorn: { t: '도토리가 쿵!', f: [
    ['떨어질 자리가<br>먼저 보여요', stone(0, 1) + stone(1, 1) + stone(1, 2, 1) + at(2, 1, ghost)],
    ['쿵! 둘 다<br>한 번씩 못 둬요', stone(0, 1) + stone(1, 1) + stone(1, 2, 1) + at(2, 1, `<g class="rc-fall">${ICON.acorn}</g>`)],
    ['지나가면<br>다시 둘 수 있어요', stone(0, 1) + stone(1, 1) + stone(1, 2, 1) + stone(2, 1)]] },
  ink: { t: '먹물이 콸콸!', f: [
    ['덮일 자리가<br>먼저 보여요', stone(0, 1) + stone(1, 1, 1) + stone(1, 2) + '<rect x="3" y="3" width="84" height="84" rx="16" fill="rgba(80,55,130,.15)" stroke="#503782" stroke-width="2.5" stroke-dasharray="7 5"/>'],
    ['돌을 기억해요!<br>먹물이도 못 봐요', `<g class="rc-ink">${ink}</g>`],
    ['걷히면 돌이<br>그대로 있어요', stone(0, 1) + stone(1, 1, 1) + stone(1, 2)]] },
  jelly: { t: '젤리가 미끌!', f: [
    ['젤리 칸에<br>돌을 두면', at(0, 1, ICON.jelly) + stone(0, 0, 1) + at(0, 1, '<circle r="11" fill="#3a3135" opacity=".75"/>')],
    ['화살표 쪽으로<br>한 칸 미끄러져요', at(0, 1, ICON.jelly) + stone(0, 0, 1) + `<g class="rc-slide">${stone(1, 1)}</g>`],
    ['옆이 차 있으면<br>그 자리에 서요', at(0, 1, ICON.jelly) + stone(0, 1) + stone(1, 1, 1)]] },
  magic: { t: '마법은 저마다 한 번씩', f: [
    ['<b>바람</b><br>내 돌을 옆 칸으로', stone(0, 1) + at(1, 1, '<circle r="12" fill="none" stroke="#3a3135" stroke-width="2" stroke-dasharray="4 3"/>') + `<g class="rc-slide">${stone(2, 1)}</g>` + at(1, 0, ICON.wind)],
    ['<b>방패</b><br>둘레를 못 얼려요', '<rect x="2" y="2" width="86" height="86" rx="12" fill="rgba(47,158,107,.18)"/>' + stone(1, 1) + at(1, 1, ICON.shield)],
    ['<b>얼음</b><br>빈 칸을 잠깐 막아요', stone(0, 1, 1) + stone(1, 1, 1) + at(2, 1, `<g class="rc-fall">${ICON.ice}</g>`)]] },
};
export const ruleTitle = k => CARDS[k]?.t || '';
export function ruleCard(k) {
  const c = CARDS[k]; if (!c) return '';
  const grid = [0, 1, 2].map(i => `<path d="M${i * C + 15} 4V86M4 ${i * C + 15}H86" stroke="#a47a48" stroke-width="1.5"/>`).join('');
  return `<div class="rulecard"><h3>${c.t}</h3><div class="rc-row">${c.f.map(([x, s]) => `<figure><svg viewBox="0 0 90 90" aria-hidden="true"><rect width="90" height="90" rx="10" fill="#edc98f"/>${grid}${s}</svg><figcaption>${x}</figcaption></figure>`).join('')}</div></div>`;
}
export const spellIcon = k => `<svg viewBox="-16 -16 32 32" aria-hidden="true">${ICON[k]}</svg>`;
