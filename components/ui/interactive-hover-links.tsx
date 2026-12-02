import { useMotionValue, motion, useSpring, useTransform, useReducedMotion } from "motion/react";
import React, { useRef } from "react";
import { ArrowRight } from "lucide-react";

export interface InteractiveLink {
  heading: string;
  imgSrc: string;
  subheading: string;
  href: string;
}

interface InteractiveHoverLinksProps {
  links?: InteractiveLink[];
  variant?: "default" | "nav";
}

export function InteractiveHoverLinks({ links = INTERACTIVE_LINKS, variant = "default" }: InteractiveHoverLinksProps) {
  if (variant === "nav") {
    return (
      <nav aria-label="Primary" className="interactive-links-nav">
        {links.map((link) => <Link key={link.heading} {...link} variant="nav" />)}
      </nav>
    );
  }
  return (
    <section aria-label="Explore study subjects" className="bg-background w-full px-5 py-10 md:px-8 md:py-16">
      <div className="mx-auto max-w-5xl">
        {links.map((link) => <Link key={link.heading} {...link} variant="default" />)}
      </div>
    </section>
  );
}

function Link({ heading, imgSrc, subheading, href, variant = "default" }: InteractiveLink & { variant?: "default" | "nav" }) {
  const ref = useRef<HTMLAnchorElement | null>(null);
  const reduceMotion = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const mouseXSpring = useSpring(x, { stiffness: 180, damping: 22 });
  const mouseYSpring = useSpring(y, { stiffness: 180, damping: 22 });
  const top = useTransform(mouseYSpring, [0.5, -0.5], ["40%", "60%"]);
  const left = useTransform(mouseXSpring, [0.5, -0.5], ["60%", "40%"]);

  const handleMouseMove = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (!ref.current || reduceMotion) return;
    const rect = ref.current.getBoundingClientRect();
    x.set((event.clientX - rect.left) / rect.width - 0.5);
    y.set((event.clientY - rect.top) / rect.height - 0.5);
  };
  const reset = () => { x.set(0); y.set(0); };

  return (
    <motion.a
      href={href}
      ref={ref}
      onMouseMove={handleMouseMove}
      onMouseLeave={reset}
      onFocus={() => { if (!reduceMotion) x.set(0.22); }}
      onBlur={reset}
      initial="initial"
      whileHover="whileHover"
      whileFocus="whileHover"
      className={variant === "nav"
        ? "interactive-nav-link group relative flex items-center justify-center rounded-lg px-3 py-2 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        : "group relative flex min-h-[102px] items-center justify-between border-b border-border py-5 transition-colors duration-300 hover:border-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:min-h-[132px] md:py-7"}
    >
      <div className={variant === "nav" ? "relative z-10" : "relative z-10"}>
        <motion.span
          variants={{ initial: { x: 0 }, whileHover: { x: reduceMotion ? 0 : -8 } }}
          transition={{ type: "spring", staggerChildren: 0.025, delayChildren: 0.04 }}
          className={variant === "nav"
            ? "block whitespace-nowrap text-sm font-semibold text-muted-foreground transition-colors group-hover:text-foreground group-focus-visible:text-foreground"
            : "block text-3xl font-semibold tracking-tight text-muted-foreground transition-colors duration-300 group-hover:text-foreground group-focus-visible:text-foreground md:text-5xl"}
        >
          {heading.split("").map((letter, index) => (
            <motion.span key={`${letter}-${index}`} variants={{ initial: { x: 0 }, whileHover: { x: reduceMotion ? 0 : 8 } }} transition={{ type: "spring", stiffness: 220, damping: 18 }} className="inline-block">
              {letter === " " ? "\u00a0" : letter}
            </motion.span>
          ))}
        </motion.span>
        <span className={variant === "nav" ? "sr-only" : "mt-1 block text-sm text-muted-foreground transition-colors group-hover:text-foreground md:text-base"}>{subheading}</span>
      </div>

      <motion.img
        style={{ top, left, x: variant === "nav" ? "-50%" : "-10%", y: variant === "nav" ? "0%" : "-50%" }}
        variants={{ initial: { scale: 0.78, rotate: -8, opacity: 0 }, whileHover: { scale: 1, rotate: 5, opacity: 1 } }}
        transition={{ type: "spring", stiffness: 220, damping: 20 }}
        src={imgSrc}
        loading="lazy"
        className={variant === "nav"
          ? "interactive-nav-image pointer-events-none absolute z-30 hidden h-28 w-44 rounded-xl border border-white/60 object-cover shadow-xl md:block"
          : "pointer-events-none absolute z-0 hidden h-32 w-48 rounded-xl border border-white/60 object-cover shadow-xl md:block lg:h-40 lg:w-60"}
        alt=""
        aria-hidden="true"
      />
      <motion.span
        variants={{ initial: { x: "35%", opacity: 0 }, whileHover: { x: "0%", opacity: 1 } }}
        transition={{ type: "spring", stiffness: 240, damping: 22 }}
        className={variant === "nav"
          ? "relative z-10 ml-1 flex h-6 w-6 shrink-0 items-center justify-center text-foreground opacity-0 transition-all group-hover:ml-2 group-hover:opacity-100 group-focus-visible:opacity-100"
          : "relative z-10 ml-5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-white text-foreground transition-colors group-hover:border-foreground group-hover:bg-foreground group-hover:text-white group-focus-visible:bg-foreground group-focus-visible:text-white"}
      >
        <ArrowRight aria-hidden="true" className={variant === "nav" ? "size-4" : "size-5"} />
        <span className="sr-only">Open {heading} notes</span>
      </motion.span>
    </motion.a>
  );
}

export const INTERACTIVE_LINKS: InteractiveLink[] = [
  { heading: "Biology", subheading: "Review systems, processes, and key terms", imgSrc: "https://images.unsplash.com/photo-1532187863486-abf9dbad1b69?auto=format&fit=crop&w=900&q=85", href: "#studio" },
  { heading: "History", subheading: "Organize timelines, evidence, and events", imgSrc: "https://images.unsplash.com/photo-1461360370896-922624d12aa1?auto=format&fit=crop&w=900&q=85", href: "#studio" },
  { heading: "Mathematics", subheading: "Keep formulas and worked examples together", imgSrc: "https://images.unsplash.com/photo-1509228468518-180dd4864904?auto=format&fit=crop&w=900&q=85", href: "#studio" },
  { heading: "Literature", subheading: "Capture themes, quotes, and close readings", imgSrc: "https://images.unsplash.com/photo-1455390582262-044cdead277a?auto=format&fit=crop&w=900&q=85", href: "#studio" },
  { heading: "Exam revision", subheading: "Build a clear page for your next study session", imgSrc: "https://images.unsplash.com/photo-1434030216411-0b793f4b4173?auto=format&fit=crop&w=900&q=85", href: "#studio" },
];
