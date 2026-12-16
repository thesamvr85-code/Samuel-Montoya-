const SCENES = [
  {
    id: "hook",
    start: 0,
    end: 7,
    line: "¿Qué pasaría si cada día ganaras el doble que el día anterior?"
  },
  {
    id: "firstDays",
    start: 7,
    end: 16,
    line: "El primer día recibes cincuenta dólares. El segundo, cien. El tercero, doscientos."
  },
  {
    id: "yearMontage",
    start: 16,
    end: 25,
    line: "Y así, día tras día, durante un año completo."
  },
  {
    id: "yearTotal",
    start: 25,
    end: 34,
    line: "Al final del primer año tendrías ciento ochenta y ocho seguido de ciento nueve ceros. Más dinero del que existe actualmente en todo el planeta."
  },
  {
    id: "twoYears",
    start: 34,
    end: 43,
    line: "En solo dos años la cifra se vuelve tan absurda que ya no cabe en ninguna calculadora. Podrías comprar países enteros. Varias veces."
  },
  {
    id: "hundredYears",
    start: 43,
    end: 52,
    line: "Y si ese mismo proceso continuara durante cien años, serías dueño de más riqueza de la que la humanidad podría producir en mil generaciones."
  },
  {
    id: "overwhelmed",
    start: 52,
    end: 60,
    line: "Pero aquí viene la pregunta real: ¿seguirías siendo tú, o el dinero te habría convertido en otra cosa?"
  },
  {
    id: "final",
    start: 60,
    end: 67,
    line: "¿El dinero te habría convertido en otra cosa?"
  }
];

const MONTAGE_STEPS = [
  [0.0, 4, 400],
  [0.8, 5, 800],
  [1.6, 6, 1600],
  [2.4, 7, 3200],
  [3.2, 8, 6400],
  [4.0, 9, 12800],
  [4.8, 10, 25600],
  [5.6, 12, 102400],
  [6.4, 15, 819200],
  [7.0, 20, 26214400],
  [7.6, 36, 50 * Math.pow(2, 35)],
  [8.3, 365, null]
];

const YEAR2 = 50n * 2n ** 729n;
const YEAR100 = 50n * 2n ** 36500n;

function sciParts(bigintValue) {
  const s = bigintValue.toString();
  return {
    head: s[0] + "." + s.slice(1, 3),
    exp: s.length - 1,
    digits: s.length,
    raw: s
  };
}

function charSVG(expr) {
  return '<svg class="char expr-' + expr + '" viewBox="0 0 200 300" aria-hidden="true">' +
    '<g class="bob">' +
    '<rect x="70" y="198" width="22" height="72" rx="9" fill="#20242E"/>' +
    '<rect x="108" y="198" width="22" height="72" rx="9" fill="#20242E"/>' +
    '<rect x="56" y="118" width="88" height="90" rx="18" fill="#E4572E"/>' +
    '<rect x="38" y="126" width="18" height="72" rx="9" fill="#C74722"/>' +
    '<rect x="144" y="126" width="18" height="72" rx="9" fill="#C74722"/>' +
    '<circle cx="100" cy="76" r="38" fill="#F2C094"/>' +
    '<path d="M62 66 Q66 28 100 28 Q134 28 138 66 Q120 50 100 52 Q80 50 62 66 Z" fill="#26160E"/>' +
    '<g class="eyes">' +
    '<circle cx="87" cy="76" r="4.5" fill="#101014"/>' +
    '<circle cx="113" cy="76" r="4.5" fill="#101014"/>' +
    '</g>' +
    '<rect class="m-flat" x="88" y="95" width="24" height="4.5" rx="2.25" fill="#7A3B2E"/>' +
    '<circle class="m-awed" cx="100" cy="97" r="6" fill="#7A3B2E"/>' +
    '</g>' +
    '</svg>';
}

function personSVG(opacity) {
  return '<svg viewBox="0 0 40 80">' +
    '<circle cx="20" cy="12" r="9" fill="#FFFFFF" opacity="' + opacity + '"/>' +
    '<rect x="12" y="24" width="16" height="30" rx="7" fill="#FFFFFF" opacity="' + opacity + '"/>' +
    '<rect x="13" y="56" width="5" height="22" rx="2" fill="#FFFFFF" opacity="' + opacity + '"/>' +
    '<rect x="22" y="56" width="5" height="22" rx="2" fill="#FFFFFF" opacity="' + opacity + '"/>' +
    '</svg>';
}
