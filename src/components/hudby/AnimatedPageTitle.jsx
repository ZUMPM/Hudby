import type { ElementType } from "react";
import TechText from "@/components/reactbits/TechText";

export default function AnimatedPageTitle({
  text,
  fontSize = 30,
  as: Heading = "h1",
  className = "",
  introDuration = 1.35,
  align = "left",
}: {
  text: string;
  fontSize?: number;
  as?: ElementType;
  className?: string;
  introDuration?: number;
  align?: "left" | "center" | "right";
}) {
  const visualHeight = Math.ceil(fontSize * 1.5);

  return (
    <Heading className={`relative z-10 overflow-visible ${className}`.trim()}>
      <span className="sr-only">{text}</span>
      <div aria-hidden="true" className="relative z-10 w-full overflow-visible px-2">
        <TechText
          text={text}
          fontSize={fontSize}
          fontWeight={600}
          letterSpacing={-0.05}
          align={align}
          reveal="letter"
          selection
          labels={false}
          specks={0}
          draggable={false}
          clickKick={false}
          sweep={false}
          intro="type"
          introDuration={introDuration}
          bounce={0.18}
          style={{ width: "100%", height: visualHeight + "px" }}
        />
      </div>
    </Heading>
  );
}
