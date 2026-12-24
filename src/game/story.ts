/** Original Chinese lines for immersion — not published translations. */

export const ROSE_LINES = {
  water: [
    '谢谢你……不过请小心一点，别弄湿我的花瓣。',
    '水很凉。再过来一点，我才看得见你。',
    '你回来了。我其实……有一点点想你。',
  ],
  breeze: [
    '风又来了。请帮我罩上玻璃罩，好吗？',
    '我的花瓣最怕风。罩子还在那儿吧？',
  ],
  thorns: [
    '你看见我的刺了吗？一共四根，很厉害的。',
    '老虎来了也不怕。我有刺。',
  ],
  proud: [
    '宇宙里再没有一朵花像我一样。',
    '请好好看着我。我今天特别漂亮。',
  ],
  upgrade: [
    '我好像又高了一点。你有没有注意到？',
    '谢谢你照料我。我会努力开得更好。',
  ],
};

export const WHISPERS = {
  baobab: [
    '很小的坏种子，也要趁早拔掉。',
    '猴面包树小时候很可爱，长大就会挤破星球。',
  ],
  volcano: [
    '火山清扫干净了，暖风会轻轻吹过来。',
    '熄灭的火山也要擦一擦，才显得有礼貌。',
  ],
  sunset: [
    '人难过的时候，就会喜欢看日落。',
    '有些日子，只要看看夕阳就够了。',
    '日落的光，会把心事染成金色。',
  ],
  princeWalk: [
    '小王子在星球上慢慢散步，像在想一件很远的事。',
  ],
  sheepBox: [
    '盒子里的小羊还在轻轻呼吸，星光一闪一闪。',
  ],
};

export function pickLine(lines: string[], salt = Date.now()): string {
  return lines[Math.abs(salt) % lines.length];
}
