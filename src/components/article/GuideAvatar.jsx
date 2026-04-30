// 程序化生成的 SVG 线条风头像：根据 guide.name 做哈希，派生面部特征
function hashStr(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h << 5) - h + s.charCodeAt(i);
  return Math.abs(h);
}

function pick(arr, h, salt) {
  return arr[(h + salt * 31) % arr.length];
}

export default function GuideAvatar({ guide, size = 72, className = '' }) {
  const name = guide?.name || 'A';
  const h = hashStr(name + (guide?.role || ''));

  const skinTones = ['#fde1c8', '#f6cba5', '#e5b48a', '#c99876', '#a77855'];
  const hairColors = ['#2d1e16', '#4a2f1a', '#6e4a2a', '#a06a3f', '#c58a4b', '#e3b88f'];
  const accessoryColors = ['#7c3aed', '#06b6d4', '#f59e0b', '#ec4899', '#10b981'];
  const eyeStyles = ['round', 'almond', 'line'];
  const hairStyles = ['short', 'long', 'bun', 'bald', 'curly'];
  const accessories = ['glasses', 'monocle', 'none', 'bowtie', 'scarf'];
  const mouthStyles = ['smile', 'straight', 'smirk'];

  const skin = pick(skinTones, h, 1);
  const hair = pick(hairColors, h, 2);
  const accColor = pick(accessoryColors, h, 3);
  const eyeStyle = pick(eyeStyles, h, 4);
  const hairStyle = pick(hairStyles, h, 5);
  const accessory = pick(accessories, h, 6);
  const mouth = pick(mouthStyles, h, 7);

  const bgColor = pick(['#ede9fe', '#dbeafe', '#fef3c7', '#dcfce7', '#fce7f3'], h, 8);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={`am-avatar-svg ${className}`}
      aria-label={`${guide?.name || ''} 头像`}
    >
      <circle cx="50" cy="50" r="48" fill={bgColor} />

      {/* 发型（后层） */}
      {hairStyle === 'long' && (
        <path d="M22,55 Q22,85 50,90 Q78,85 78,55 Q78,20 50,20 Q22,20 22,55 Z" fill={hair} />
      )}
      {hairStyle === 'bun' && (
        <circle cx="50" cy="22" r="10" fill={hair} />
      )}

      {/* 脸 */}
      <ellipse cx="50" cy="56" rx="22" ry="25" fill={skin} stroke="#1e293b" strokeWidth="1.8" />

      {/* 发型（前层） */}
      {hairStyle === 'short' && (
        <path d="M30,42 Q30,28 50,26 Q70,28 70,42 Q65,38 50,38 Q35,38 30,42 Z" fill={hair} stroke="#1e293b" strokeWidth="1.6" />
      )}
      {hairStyle === 'curly' && (
        <g fill={hair} stroke="#1e293b" strokeWidth="1.4">
          <circle cx="34" cy="34" r="5" />
          <circle cx="42" cy="29" r="5" />
          <circle cx="50" cy="27" r="5" />
          <circle cx="58" cy="29" r="5" />
          <circle cx="66" cy="34" r="5" />
        </g>
      )}
      {hairStyle === 'bald' && (
        <path d="M32,42 Q38,36 50,36 Q62,36 68,42" fill="none" stroke="#1e293b" strokeWidth="1.6" strokeLinecap="round" />
      )}

      {/* 眼睛 */}
      {eyeStyle === 'round' && (
        <>
          <circle cx="41" cy="52" r="2.2" fill="#1e293b" />
          <circle cx="59" cy="52" r="2.2" fill="#1e293b" />
        </>
      )}
      {eyeStyle === 'almond' && (
        <>
          <path d="M38,52 Q41,49 44,52 Q41,54 38,52" fill="#1e293b" />
          <path d="M56,52 Q59,49 62,52 Q59,54 56,52" fill="#1e293b" />
        </>
      )}
      {eyeStyle === 'line' && (
        <>
          <line x1="38" y1="52" x2="44" y2="52" stroke="#1e293b" strokeWidth="2" strokeLinecap="round" />
          <line x1="56" y1="52" x2="62" y2="52" stroke="#1e293b" strokeWidth="2" strokeLinecap="round" />
        </>
      )}

      {/* 嘴巴 */}
      {mouth === 'smile' && (
        <path d="M43,68 Q50,73 57,68" fill="none" stroke="#1e293b" strokeWidth="1.8" strokeLinecap="round" />
      )}
      {mouth === 'straight' && (
        <line x1="44" y1="69" x2="56" y2="69" stroke="#1e293b" strokeWidth="1.8" strokeLinecap="round" />
      )}
      {mouth === 'smirk' && (
        <path d="M43,69 Q52,72 57,67" fill="none" stroke="#1e293b" strokeWidth="1.8" strokeLinecap="round" />
      )}

      {/* 眼镜/配饰 */}
      {accessory === 'glasses' && (
        <g fill="none" stroke={accColor} strokeWidth="1.8">
          <circle cx="41" cy="52" r="5.5" />
          <circle cx="59" cy="52" r="5.5" />
          <line x1="46.5" y1="52" x2="53.5" y2="52" />
        </g>
      )}
      {accessory === 'monocle' && (
        <g fill="none" stroke={accColor} strokeWidth="1.6">
          <circle cx="59" cy="52" r="6" />
          <line x1="63" y1="56" x2="67" y2="62" />
        </g>
      )}
      {accessory === 'bowtie' && (
        <path d="M42,84 L50,80 L58,84 L58,88 L50,84 L42,88 Z" fill={accColor} stroke="#1e293b" strokeWidth="1.2" />
      )}
      {accessory === 'scarf' && (
        <path d="M30,82 Q50,76 70,82 L70,92 L30,92 Z" fill={accColor} stroke="#1e293b" strokeWidth="1.2" />
      )}

      {/* 腮红 */}
      <circle cx="36" cy="62" r="2" fill="#fda4af" opacity="0.5" />
      <circle cx="64" cy="62" r="2" fill="#fda4af" opacity="0.5" />
    </svg>
  );
}
