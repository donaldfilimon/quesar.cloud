import type { SVGProps } from "react";

/** The app's own mark: a pointed arch, its doorway and a spark. */
export function Mark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 1024 1024" fill="currentColor" aria-hidden="true" {...props}>
      <path
        fillRule="evenodd"
        d="M196 816V476C196 290 372 178 512 118 652 178 828 290 828 476V816Q828 888 756 888H268Q196 888 196 816ZM354 812V672C354 574 438 524 512 492 586 524 670 574 670 672V812Q670 858 624 858H400Q354 858 354 812ZM512 232C526,300 550,324 618,338C550,352 526,376 512,444C498,376 474,352 406,338C474,324 498,300 512,232Z"
      />
    </svg>
  );
}
