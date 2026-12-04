import { useId } from "react";

// Das StrawMind-M-Logo: gleiche Pfade und Verläufe wie in der App (ohne Orange).
const FRONT = "M 191,512 H 470 C 502,512 528,491 546,460 L 625,322 C 641,294 664,280 691,280 C 718,280 741,295 758,323 L 852,477 Q 864,497 876,477 L 970,323 C 987,295 1010,280 1037,280 C 1064,280 1087,294 1103,322 L 1182,460 C 1200,491 1226,512 1258,512 H 1537 A 32.5,32.5 0 0 1 1537,577 H 1176 C 1150,577 1132,568 1121,550 L 1019,389 L 911,551 C 900,569 883,579 864,579 C 845,579 828,569 817,551 L 709,389 L 607,550 C 596,568 578,577 552,577 H 191 A 32.5,32.5 0 0 1 191,512 Z";
const LEFT = "M 191,512 H 470 C 550,512 622,369 682,369 C 695,369 702,376 709,389 L 607,550 C 596,568 578,577 552,577 H 191 A 32.5,32.5 0 0 1 191,512 Z";
const RIGHT = "M 1019,389 C 1026,376 1033,369 1046,369 C 1106,369 1178,512 1258,512 H 1537 A 32.5,32.5 0 0 1 1537,577 H 1176 C 1150,577 1132,568 1121,550 Z";
const MID = "M 470,512 C 502,512 528,491 546,460 L 625,322 C 641,294 664,280 691,280 C 718,280 741,295 758,323 L 852,477 Q 864,497 876,477 L 970,323 C 987,295 1010,280 1037,280 C 1064,280 1087,294 1103,322 L 1182,460 C 1200,491 1226,512 1258,512 C 1178,512 1106,369 1046,369 C 1033,369 1026,376 1019,389 L 911,551 C 900,569 883,579 864,579 C 845,579 828,569 817,551 L 709,389 C 702,376 695,369 682,369 C 622,369 550,512 470,512 Z";

const FRONT_STOPS = [["0", "#FFF54A"], [".17", "#FFFDD5"], [".32", "#FFC3E7"], [".5", "#FF69C5"], [".65", "#FF7DCE"], [".8", "#FF54BF"], ["1", "#FF009E"]];

export function Logo({ width = 156, className = "", style }) {
  const u = useId().replace(/[^a-zA-Z0-9]/g, "");
  const id = (n) => `${n}${u}`;
  return (
    <svg className={"sm-logo " + className} width={width} viewBox="158.5 280 1411 299" style={{ height: "auto", ...style }} role="img" aria-label="StrawMind">
      <defs>
        <linearGradient id={id("f")} gradientUnits="userSpaceOnUse" x1="500" y1="390" x2="1240" y2="430">
          {FRONT_STOPS.map(([o, c]) => <stop key={o} offset={o} stopColor={c} />)}
        </linearGradient>
        <linearGradient id={id("l")} gradientUnits="userSpaceOnUse" x1="160" y1="540" x2="710" y2="460">
          <stop offset="0" stopColor="#FFEB00" /><stop offset=".35" stopColor="#FFED17" /><stop offset=".64" stopColor="#FFF54A" /><stop offset="1" stopColor="#FFFFA2" />
        </linearGradient>
        <radialGradient id={id("ll")} gradientUnits="userSpaceOnUse" cx="408" cy="544" r="160" gradientTransform="translate(0 300) scale(1 .45)">
          <stop stopColor="#FFFFA2" stopOpacity=".32" /><stop offset="1" stopColor="#FFFFA2" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id("r")} gradientUnits="userSpaceOnUse" x1="1030" y1="440" x2="1570" y2="550">
          <stop offset="0" stopColor="#E5007F" /><stop offset=".38" stopColor="#FF30B9" /><stop offset=".67" stopColor="#FF16A6" /><stop offset="1" stopColor="#FA0090" />
        </linearGradient>
        <radialGradient id={id("g")} gradientUnits="userSpaceOnUse" cx="623" cy="405" r="145" gradientTransform="translate(0 182) scale(1 .55)">
          <stop stopColor="#FFFDD5" stopOpacity=".55" /><stop offset="1" stopColor="#FFFDD5" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={id("p")} gradientUnits="userSpaceOnUse" cx="1003" cy="392" r="143" gradientTransform="translate(0 157) scale(1 .6)">
          <stop stopColor="#FFC3E7" stopOpacity=".42" /><stop offset="1" stopColor="#FFC3E7" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={id("b")} gradientUnits="userSpaceOnUse" cx="855" cy="603" r="110" gradientTransform="translate(0 241) scale(1 .6)">
          <stop stopColor="#FFB2EE" stopOpacity=".36" /><stop offset="1" stopColor="#FFB2EE" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path d={FRONT} fill={`url(#${id("f")})`} />
      <path d={LEFT} fill={`url(#${id("l")})`} />
      <path d={LEFT} fill={`url(#${id("ll")})`} />
      <path d={RIGHT} fill={`url(#${id("r")})`} />
      <path d={MID} fill={`url(#${id("f")})`} />
      <path d={MID} fill={`url(#${id("g")})`} />
      <path d={MID} fill={`url(#${id("p")})`} />
      <path d={MID} fill={`url(#${id("b")})`} />
    </svg>
  );
}
