import type { SVGProps } from "react";

/** The app icon, from the same paths as AbbeyIcon.swift: the sphere, light folded in it, the doorway and a spark. */
export function AppIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 1024 1024" aria-hidden="true" {...props}>
      <defs>
        {(
          [
            ["ground", "#292175", "#0d0a33"],
            ["halo", "#9e73ff", "#4d99ff"],
            ["ball", "#db80ff", "#6638f2"],
            ["tide", "#381fc7", "#1f0f80"],
            ["folds", "#6bedff", "#4d80ff"],
            ["glint", "#ffffff", "#bffaff"],
            ["door", "#ffffff", "#b3edff"],
            ["beam", "#ffffff", "#e6faff"],
            ["spark", "#fff2bd", "#ffe89e"],
          ] as const
        ).map(([id, top, bottom]) => (
          <linearGradient key={id} id={`icon-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={top} />
            <stop offset="1" stopColor={bottom} />
          </linearGradient>
        ))}
      </defs>
      <rect width="1024" height="1024" rx="230" fill="url(#icon-ground)" />
      <circle cx="512" cy="512" r="384" fill="url(#icon-halo)" opacity="0.13" />
      <circle cx="512" cy="512" r="336" fill="url(#icon-ball)" />
      <path
        d="M184 574C262 668 372 640 470 668 588 702 690 690 824 640 776 766 652 848 512 848 352 848 218 730 184 574Z"
        fill="url(#icon-tide)"
        opacity="0.6"
      />
      <path
        d="M179 553A336 336 0 0 1 520 176C424 214 372 286 404 344 436 398 540 366 612 312 676 264 738 262 787 317A336 336 0 0 1 847 487C792 404 712 388 640 424 552 468 446 520 346 470 272 434 214 470 179 553Z"
        fill="url(#icon-folds)"
        opacity="0.78"
      />
      <path
        d="M246 306C214 372 214 414 262 420 330 428 372 470 452 462 556 450 622 372 716 352 770 342 806 372 830 410 800 330 742 286 672 306 596 328 540 402 452 400 380 398 362 340 300 338 272 338 256 330 246 306Z"
        fill="url(#icon-glint)"
        opacity="0.55"
      />
      <circle
        cx="512"
        cy="512"
        r="333"
        fill="none"
        stroke="#fff"
        strokeOpacity="0.35"
        strokeWidth="7"
      />
      <path
        d="M372 664V540C372 436 440 370 512 332 584 370 652 436 652 540V664Q652 706 610 706H414Q372 706 372 664Z"
        fill="url(#icon-door)"
        opacity="0.72"
        stroke="#fff"
        strokeWidth="6"
      />
      <path
        d="M436 706V566C436 506 474 466 512 444 550 466 588 506 588 566V706Z"
        fill="url(#icon-beam)"
        opacity="0.95"
      />
      <path
        d="M786 158C798 214 820 236 876 248 820 260 798 282 786 338 774 282 752 260 696 248 752 236 774 214 786 158Z"
        fill="url(#icon-spark)"
      />
    </svg>
  );
}
