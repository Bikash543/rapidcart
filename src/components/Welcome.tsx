"use client";

import Image from "next/image";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useSpring,
} from "motion/react";
import {
  useEffect,
  useState,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from "react";

const collections = [
  {
    name: "Fresh produce",
    caption: "Naturally colourful.",
    image: "https://images.unsplash.com/photo-1619566636858-adf3ef46400b?auto=format&fit=crop&w=1400&q=85",
    alt: "A colourful selection of fresh seasonal fruit",
  },
  {
    name: "Pantry essentials",
    caption: "Beautifully stocked.",
    image: "https://images.unsplash.com/photo-1543168256-418811576931?auto=format&fit=crop&w=1400&q=85",
    alt: "Fresh groceries and everyday pantry essentials",
  },
  {
    name: "Freshly baked",
    caption: "A better kind of morning.",
    image: "https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=1400&q=85",
    alt: "A selection of golden artisan bread",
  },
];

function Icon({
  kind,
  className = "h-5 w-5",
}: {
  kind: "arrow" | "leaf" | "bag" | "truck";
  className?: string;
}) {
  const paths: Record<typeof kind, ReactNode> = {
    arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
    leaf: <><path d="M20 4C11 3 4 7 5 14c.5 4 5 6 8 4 5-3 7-9 7-14Z" /><path d="M4 21 15 10" /></>,
    bag: <><path d="M5 7h14l1 14H4L5 7Z" /><path d="M8 8V6a4 4 0 0 1 8 0v2" /></>,
    truck: <><path d="M3 6h11v11H3V6Zm11 4h4l3 4v3h-7" /><circle cx="7" cy="18" r="2" /><circle cx="18" cy="18" r="2" /></>,
  };
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={className}>
      {paths[kind]}
    </svg>
  );
}

type propType={
  nextStep:(s:number)=>void
}

export default function Welcome({nextStep}:propType) {
  const reduceMotion = useReducedMotion();
  const [selected, setSelected] = useState(0);
  const tiltX = useSpring(0, { stiffness: 110, damping: 25 });
  const tiltY = useSpring(0, { stiffness: 110, damping: 25 });
  const collection = collections[selected];
  const ease = [0.22, 1, 0.36, 1] as const;

  // Clear section bookmarks left by the previous welcome-page design.
  useEffect(() => {
    if (["#essentials", "#collection", "#welcome-main"].includes(window.location.hash)) {
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname + window.location.search,
      );
    }
  }, []);

  function scrollToSection(event: MouseEvent<HTMLAnchorElement>, id: string) {
    event.preventDefault();
    const section = document.getElementById(id);
    section?.focus({ preventScroll: true });
    section?.scrollIntoView({ behavior: reduceMotion ? "instant" : "smooth", block: "start" });
  }

  const reveal = (delay = 0) => ({
    initial: { opacity: 0, y: reduceMotion ? 0 : 22 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: reduceMotion ? 0 : 0.9, delay: reduceMotion ? 0 : delay, ease },
  });

  function moveImage(event: PointerEvent<HTMLDivElement>) {
    if (reduceMotion || event.pointerType !== "mouse") return;
    const bounds = event.currentTarget.getBoundingClientRect();
    tiltX.set(-((event.clientY - bounds.top) / bounds.height - 0.5) * 3);
    tiltY.set(((event.clientX - bounds.left) / bounds.width - 0.5) * 3);
  }

  const focus = "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#294D3E]";

  return (
    <div className="relative min-h-svh overflow-x-clip bg-[#F7F6F2] font-sans text-[#203D30] antialiased selection:bg-[#DCE5CA] [&_button]:cursor-pointer [&_button:disabled]:cursor-wait">
      <a
        href="/register"
        onClick={(event) => scrollToSection(event, "welcome-main")}
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-4"
      >
        Skip to content
      </a>

      <div className="mx-auto max-w-[1440px] px-6 sm:px-10 lg:px-16 xl:px-20">
        <motion.header
          {...reveal()}
          className="flex items-center justify-between border-b border-[#203D30]/10 py-6 sm:py-7"
        >
          <a
            href="/register"
            onClick={(event) => scrollToSection(event, "welcome-main")}
            aria-label="RapidCart home"
            className={`flex items-center gap-2.5 rounded-sm ${focus}`}
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-[13px] bg-[#203D30] text-[#E1E9CB]">
              <Icon kind="bag" className="h-[22px] w-[22px]" />
            </span>
            <span className="text-[23px] font-semibold tracking-[-1.1px]">
              rapidcart<span className="text-[#8B996E]">.</span>
            </span>
          </a>
          <div className="flex items-center gap-8">
            <a
              href="/register"
              onClick={(event) => scrollToSection(event, "collection")}
              className={`hidden rounded-sm text-xs font-medium text-[#6A7468] transition hover:text-[#203D30] sm:block ${focus}`}
            >
              Discover
            </a>
            <button
              type="button"
              onClick={() => nextStep(2)}
              className={`group flex items-center gap-3 rounded-full border border-[#203D30]/20 px-4 py-2.5 text-xs font-medium transition hover:border-[#203D30] hover:bg-white sm:px-5 ${focus}`}
            >
              Get started{" "}
              <span className="transition-transform motion-safe:group-hover:translate-x-1">
                <Icon kind="arrow" className="h-4 w-4" />
              </span>
            </button>
          </div>
        </motion.header>

        <main
          id="welcome-main"
          tabIndex={-1}
          className="grid items-center gap-11 py-12 sm:py-14 lg:min-h-[calc(100svh-170px)] lg:grid-cols-[1.04fr_1fr] lg:gap-12 lg:py-12 xl:gap-20"
        >
          <div className="relative z-10 lg:py-8">
            <motion.div
              {...reveal(0.1)}
              className="mb-7 flex items-center gap-3 sm:mb-9"
            >
              <span className="h-px w-7 bg-[#899675]" />
              <span className="text-[10px] font-semibold tracking-[0.23em] text-[#6E7D60]">
                YOUR EVERYDAY, ELEVATED
              </span>
            </motion.div>

            <h1
              id="welcome-heading"
              className="text-[clamp(3.2rem,6.7vw,6.4rem)] leading-[1.02] tracking-[-0.065em]"
            >
              <span className="block overflow-hidden pb-2">
                <motion.span
                  initial={{ y: reduceMotion ? 0 : "110%" }}
                  animate={{ y: 0 }}
                  transition={{
                    duration: reduceMotion ? 0 : 1,
                    delay: reduceMotion ? 0 : 0.15,
                    ease,
                  }}
                  className="block font-medium"
                >
                  Fresh living,
                </motion.span>
              </span>
              <span className="block overflow-hidden pb-3">
                <motion.span
                  initial={{ y: reduceMotion ? 0 : "110%" }}
                  animate={{ y: 0 }}
                  transition={{
                    duration: reduceMotion ? 0 : 1,
                    delay: reduceMotion ? 0 : 0.28,
                    ease,
                  }}
                  className="block font-serif font-normal italic tracking-[-0.065em] text-[#758460]"
                >
                  delivered.
                </motion.span>
              </span>
            </h1>

            <motion.p
              {...reveal(0.35)}
              className="mt-5 max-w-[330px] text-[15px] leading-[1.85] text-[#74796F] sm:mt-6 sm:text-base"
            >
              Fresh groceries. Everyday essentials.
              <br />A little more time for you.
            </motion.p>

            <motion.div {...reveal(0.45)} className="mt-8 sm:mt-10">
              <motion.button
                type="button"
                onClick={() => nextStep(2)}
                whileHover={reduceMotion ? undefined : { y: -3 }}
                whileTap={reduceMotion ? undefined : { scale: 0.98 }}
                className={`group inline-flex items-center gap-8 rounded-full bg-[#203D30] py-2.5 pl-7 pr-2.5 text-sm font-medium text-white shadow-[0_8px_24px_-10px_rgba(32,61,48,0.45)] transition-colors hover:bg-[#2D5340] ${focus}`}
              >
                Get started
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#DCE6C7] text-[#203D30] transition-transform motion-safe:group-hover:-rotate-45">
                  <Icon kind="arrow" className="h-[18px] w-[18px]" />
                </span>
              </motion.button>
            </motion.div>

            <motion.div
              {...reveal(0.55)}
              className="mt-10 flex flex-wrap items-center gap-x-5 gap-y-3 text-[11px] text-[#6D7968] sm:mt-12"
            >
              <span className="flex items-center gap-2">
                <Icon kind="leaf" className="h-4 w-4" />
                Fresh essentials
              </span>
              <span aria-hidden="true" className="h-3 w-px bg-[#D1D8C9]" />
              <span className="flex items-center gap-2">
                <Icon kind="truck" className="h-4 w-4" />
                To your doorstep
              </span>
            </motion.div>
          </div>

          <motion.section
            id="collection"
            tabIndex={-1}
            aria-label="Explore our collections"
            {...reveal(0.2)}
            className="relative mx-auto w-full max-w-[600px] scroll-mt-6"
          >
            <div
              aria-hidden="true"
              className="absolute -right-3 top-3 bottom-22 left-3 rounded-[32px] border border-[#D4DBCA] sm:-right-4 sm:top-4 sm:left-4"
            />
            <motion.div
              onPointerMove={moveImage}
              onPointerLeave={() => {
                tiltX.set(0);
                tiltY.set(0);
              }}
              style={{
                rotateX: reduceMotion ? 0 : tiltX,
                rotateY: reduceMotion ? 0 : tiltY,
                transformPerspective: 1200,
              }}
              className="relative isolate aspect-[1/1.06] overflow-hidden rounded-[26px] bg-[#E2E4D5] shadow-[0_24px_60px_-35px_rgba(32,61,48,0.4)] lg:aspect-[0.92]"
            >
              <AnimatePresence initial={false}>
                <motion.div
                  key={selected}
                  initial={{ opacity: 0, scale: reduceMotion ? 1 : 1.06 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: reduceMotion ? 0 : 0.7, ease }}
                  className="absolute inset-0"
                >
                  <Image
                    src={collection.image}
                    alt={collection.alt}
                    fill
                    sizes="(max-width: 1024px) 90vw, 550px"
                    unoptimized
                    priority={selected === 0}
                    className="object-cover"
                  />
                </motion.div>
              </AnimatePresence>
              <div className="pointer-events-none absolute inset-0 bg-linear-to-t from-[#122E21]/85 via-[#122E21]/5 to-black/10" />
              <div className="absolute inset-x-5 top-5 flex items-center justify-between sm:inset-x-7 sm:top-7">
                <span className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/15 px-3.5 py-2 text-[10px] font-medium tracking-wide text-white backdrop-blur-md">
                  <Icon kind="leaf" className="h-3.5 w-3.5" />
                  The fresh edit
                </span>
                <span className="font-mono text-[10px] tracking-widest text-white/90">
                  0{selected + 1} / 03
                </span>
              </div>
              <div className="absolute inset-x-6 bottom-7 flex items-end justify-between gap-4 text-white sm:inset-x-8 sm:bottom-9">
                <div aria-live="polite" aria-atomic="true">
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={selected}
                      initial={{ opacity: 0, y: reduceMotion ? 0 : 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: reduceMotion ? 0 : -8 }}
                      transition={{ duration: reduceMotion ? 0 : 0.22 }}
                    >
                      <p className="mb-2 text-[11px] text-white/80">
                        {collection.caption}
                      </p>
                      <h2 className="font-serif text-[32px] leading-tight tracking-[-0.03em] sm:text-[39px]">
                        {collection.name}
                      </h2>
                    </motion.div>
                  </AnimatePresence>
                </div>
                <button
                  onClick={() =>
                    setSelected((current) => (current + 1) % collections.length)
                  }
                  aria-label="Show next collection"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/40 bg-white/10 backdrop-blur-md transition hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
                >
                  <Icon kind="arrow" />
                </button>
              </div>
            </motion.div>

            <div
              className="relative mt-6 grid grid-cols-3 gap-3"
              aria-label="Choose a collection"
            >
              {collections.map((item, index) => (
                <button
                  key={item.name}
                  type="button"
                  aria-pressed={selected === index}
                  onClick={() => setSelected(index)}
                  className={`group relative flex items-center gap-2.5 rounded-lg py-3 text-left sm:gap-3 ${focus}`}
                >
                  <span className="relative hidden h-11 w-11 shrink-0 overflow-hidden rounded-[10px] bg-[#E2E4D5] min-[380px]:block">
                    <Image
                      src={item.image.replace("w=1400", "w=120")}
                      alt=""
                      fill
                      sizes="44px"
                      unoptimized
                      className={`object-cover transition duration-500 ${selected === index ? "opacity-100" : "opacity-55 group-hover:opacity-100"}`}
                    />
                  </span>
                  <span
                    className={`text-[10px] leading-4 font-medium transition-colors sm:text-xs ${selected === index ? "text-[#203D30]" : "text-[#7C8275]"}`}
                  >
                    {item.name}
                  </span>
                  {selected === index && (
                    <motion.span
                      layoutId="collection-indicator"
                      transition={
                        reduceMotion
                          ? { duration: 0 }
                          : { type: "spring", stiffness: 350, damping: 35 }
                      }
                      className="absolute inset-x-0 -bottom-1 h-[2px] rounded-full bg-[#71835C]"
                    />
                  )}
                </button>
              ))}
            </div>
          </motion.section>
        </main>

        <motion.footer
          {...reveal(0.65)}
          className="flex flex-wrap items-center justify-between gap-3 border-t border-[#203D30]/10 py-6 text-[10px] tracking-wide text-[#7B8375]"
        >
          <span>Everyday essentials. Thoughtfully delivered.</span>
          <span className="flex items-center gap-2">
            <span className="h-1 w-1 rounded-full bg-[#8D9A77]" />
            Made for your everyday.
          </span>
        </motion.footer>
      </div>
    </div>
  );
}