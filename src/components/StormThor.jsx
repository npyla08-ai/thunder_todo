import reference from "../../image.jpg";
import hammer from "../assets/thor/storm-hammer.webp";

// The masks are in the reference image's original 1200 × 2133 coordinates.
// Both joints sample the same source image, keeping the artwork registered.
export default function StormThor({ launchPoint }) {
  return (
    <svg className="thor-actor" viewBox="0 0 1182 1330" aria-hidden="true">
      <defs>
        <image id="thor-source-art" href={reference} width="1200" height="2133" />
        <clipPath id="thor-body-mask">
          <path d="M401 1010 Q413 925 473 889 Q527 847 568 852 Q599 843 630 850 Q671 840 698 868 Q740 880 767 918 Q813 964 811 1011 Q846 1053 826 1104 Q854 1128 877 1106 Q906 1081 882 1062 Q925 1070 900 1122 Q945 1063 982 1093 Q946 1081 923 1122 Q892 1161 925 1150 Q986 1108 1017 1151 Q1038 1172 1027 1201 Q1016 1159 979 1163 Q1014 1185 1020 1224 Q1031 1260 1045 1219 Q1045 1261 1013 1270 Q995 1298 951 1297 Q966 1319 993 1308 Q974 1332 936 1324 Q943 1344 959 1344 Q946 1364 916 1359 L926 1406 Q940 1471 1003 1547 L1121 1652 Q1172 1699 1169 1758 Q1165 1818 1124 1871 Q1126 1807 1091 1768 Q1054 1725 1028 1748 Q1008 1765 998 1801 Q978 1856 920 1859 Q886 1858 839 1845 L823 1883 Q826 1935 842 1964 Q864 1974 866 1998 L866 2012 Q856 2032 805 2025 Q763 2023 760 2009 L757 1983 L736 1931 Q708 1907 693 1881 L656 1869 L595 1853 Q580 1890 556 1919 L547 1968 Q548 1983 532 1991 Q491 2007 434 2007 Q402 2008 400 1996 L401 1980 Q408 1962 449 1953 L469 1936 Q473 1903 470 1866 L454 1853 Q414 1834 393 1862 Q376 1885 372 1931 Q341 1901 327 1863 Q318 1811 348 1762 L389 1701 Q421 1644 443 1590 L456 1515 L451 1455 Q428 1441 428 1401 L419 1368 Q429 1344 465 1334 Q441 1333 418 1322 Q389 1314 394 1279 Q381 1301 391 1322 Q369 1305 380 1261 Q398 1221 405 1198 Q369 1178 365 1141 Q362 1106 385 1057 Z" />
        </clipPath>
        <clipPath id="thor-arm-mask">
          <path d="M447 1418 Q460 1399 480 1410 Q505 1426 494 1469 Q487 1502 468 1542 L429 1601 Q421 1637 392 1667 L379 1678 Q365 1709 346 1706 L333 1701 Q322 1701 314 1688 Q301 1687 297 1674 Q282 1669 280 1653 Q276 1642 285 1632 Q291 1623 307 1620 Q311 1600 325 1594 Q342 1589 358 1597 L373 1591 Q387 1553 404 1536 L422 1518 Q416 1483 425 1458 Z" />
        </clipPath>
      </defs>
      <g transform="translate(-34 -726)">
      <g className="thor-torso">
        <use href="#thor-source-art" clipPath="url(#thor-body-mask)" />
        <g className="thor-arm">
          <g className="thor-wrist">
            <g transform="translate(336 1648) rotate(-132)">
              <image className="thor-held-hammer" href={hammer} x="-133" y="-59" width="348" height="118" />
              <circle ref={launchPoint} cx="153" cy="0" r="1" fill="transparent" />
            </g>
          </g>
          <use href="#thor-source-art" clipPath="url(#thor-arm-mask)" />
        </g>
      </g>
      </g>
    </svg>
  );
}
