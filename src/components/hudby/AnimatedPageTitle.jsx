import TechText from "@/components/reactbits/TechText";

export default function AnimatedPageTitle({
  text,
  fontSize = 30,
  as: Heading = "h1",
  className = "",
  introDuration = 1.35,
}) {
  const visualHeight = Math.ceil(fontSize * 1.5);

  return (
    <Heading className={className}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" className="block w-full">
        <TechText
          text={text}
          fontSize={fontSize}
          fontWeight={600}
          letterSpacing={-0.05}
          align="left"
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
      </span>
    </Heading>
  );
}
