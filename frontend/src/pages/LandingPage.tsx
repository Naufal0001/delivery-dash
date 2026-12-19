import { useEffect, useRef, useState } from "react";
import { Icon } from "../components/Icon";
import buildingAntenna from "../assets/landing/building-antenna.png";
import buildingEmpire from "../assets/landing/building-empire.png";
import buildingSlant from "../assets/landing/building-slant.png";
import buildingTriple from "../assets/landing/building-triple.png";
import bushLeft from "../assets/landing/bush-left.png";
import bushRight from "../assets/landing/bush-right.png";
import bushTall from "../assets/landing/bush-tall.png";
import bushWide from "../assets/landing/bush-wide.png";
import cyclistImg from "../assets/landing/cyclist.png";
import featureCalculatorImg from "../assets/landing/feature-calculator.jpg";
import featureHistoryImg from "../assets/landing/feature-history.jpg";
import featureReportImg from "../assets/landing/feature-report.jpg";
import featureSensorsImg from "../assets/landing/feature-sensors.png";
import ringImg from "../assets/landing/ring.png";

type FeatureSlide = {
  id: string;
  tag: string;
  title: string;
  description: string;
  highlights: string[];
  image: string;
  icon: "heart" | "calculator" | "report" | "history";
};

const FEATURE_SLIDES: FeatureSlide[] = [
  {
    id: "monitoring",
    tag: "Live IoT Telemetry",
    title: "BPM & Cycling Activity Monitoring",
    description:
      "Monitor real-time heart rate (BPM), pedaling speed (RPM), and load weight simultaneously through live IoT sensor charts with instant zone indicators.",
    highlights: ["Real-Time BPM", "Cadence (RPM) & Weight", "Sensor Zone Alerts"],
    image: featureSensorsImg,
    icon: "heart",
  },
  {
    id: "calculator",
    tag: "Goal Planner",
    title: "Calorie Calculator",
    description:
      "Plan every ride by entering your target calories to burn and expected average cycling speed to instantly calculate your estimated ride duration.",
    highlights: ["Target Calorie Goal", "Speed-Based Estimate", "Instant Ride Time"],
    image: featureCalculatorImg,
    icon: "calculator",
  },
  {
    id: "report",
    tag: "Analytics & Export",
    title: "Personal Data Report",
    description:
      "Review multi-day cycling summaries, average BPM and cadence trends, and live vs imported data proportions—ready to export to Excel, CSV, or PDF.",
    highlights: ["Multi-Day Trends", "Daily BPM Breakdown", "Export XLSX / CSV / PDF"],
    image: featureReportImg,
    icon: "report",
  },
  {
    id: "history",
    tag: "Session Archive",
    title: "Activity History",
    description:
      "Keep a complete chronological record of your cycling sessions, complete with start time, total duration, average heart rate, and estimated calories burned.",
    highlights: ["Complete Session Log", "Duration & Avg BPM", "Calories per Ride"],
    image: featureHistoryImg,
    icon: "history",
  },
];

type TeamMember = {
  id: number;
  name: string;
  role: string;
  photo?: string;
};

const TEAM_MEMBERS: TeamMember[] = Array.from({ length: 10 }, (_, idx) => ({
  id: idx + 1,
  name: `Member ${idx + 1}`,
  role: "Team Member",
}));

export function LandingPage({
  onLoginClick,
  onStartCycling,
  isLoggedIn = false,
}: {
  onLoginClick: () => void;
  onStartCycling: () => void;
  isLoggedIn?: boolean;
}) {
  const [ridingOut, setRidingOut] = useState(false);
  const [activeNav, setActiveNav] = useState<"home" | "features" | "about">("home");
  const [featuresVisible, setFeaturesVisible] = useState(false);
  const [aboutVisible, setAboutVisible] = useState(false);
  const [activeSlide, setActiveSlide] = useState(0);
  const timerRef = useRef<number | null>(null);
  const pageRef = useRef<HTMLDivElement | null>(null);
  const homeRef = useRef<HTMLElement | null>(null);
  const featuresRef = useRef<HTMLElement | null>(null);
  const aboutRef = useRef<HTMLElement | null>(null);
  const sliderRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef({ active: false, startX: 0, scrollLeft: 0 });

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  // Update active navbar item automatically when scrolling between Home, Features & About
  useEffect(() => {
    const root = pageRef.current;
    const homeEl = homeRef.current;
    const featuresEl = featuresRef.current;
    const aboutEl = aboutRef.current;
    if (!root || !homeEl || !featuresEl || !aboutEl) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.target === featuresEl) {
            if (entry.isIntersecting && entry.intersectionRatio >= 0.25) {
              setFeaturesVisible(true);
            } else if (!entry.isIntersecting) {
              setFeaturesVisible(false);
            }
          }
          if (entry.target === aboutEl) {
            if (entry.isIntersecting && entry.intersectionRatio >= 0.25) {
              setAboutVisible(true);
            } else if (!entry.isIntersecting) {
              setAboutVisible(false);
            }
          }
          if (entry.isIntersecting && entry.intersectionRatio >= 0.45) {
            if (entry.target === homeEl) setActiveNav("home");
            if (entry.target === featuresEl) setActiveNav("features");
            if (entry.target === aboutEl) setActiveNav("about");
          }
        }
      },
      { root, threshold: [0, 0.25, 0.45, 0.7] },
    );

    observer.observe(homeEl);
    observer.observe(featuresEl);
    observer.observe(aboutEl);
    return () => observer.disconnect();
  }, []);

  const scrollToSection = (section: "home" | "features" | "about") => {
    setActiveNav(section);
    if (section === "home") {
      homeRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    } else if (section === "features") {
      featuresRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    } else if (section === "about") {
      aboutRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const scrollToSlide = (index: number) => {
    const clamped = Math.max(0, Math.min(FEATURE_SLIDES.length - 1, index));
    const track = sliderRef.current;
    if (!track) return;
    const card = track.children[clamped] as HTMLElement | undefined;
    if (card) {
      card.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "center",
      });
    }
    setActiveSlide(clamped);
  };

  const handleSliderScroll = () => {
    const track = sliderRef.current;
    if (!track) return;
    const center = track.scrollLeft + track.clientWidth / 2;
    let closestIndex = 0;
    let closestDistance = Number.POSITIVE_INFINITY;
    Array.from(track.children).forEach((child, index) => {
      const el = child as HTMLElement;
      const elCenter = el.offsetLeft + el.offsetWidth / 2;
      const dist = Math.abs(elCenter - center);
      if (dist < closestDistance) {
        closestDistance = dist;
        closestIndex = index;
      }
    });
    setActiveSlide(closestIndex);
  };

  const handleSliderMouseDown = (event: React.MouseEvent<HTMLDivElement>) => {
    const track = sliderRef.current;
    if (!track) return;
    dragRef.current = {
      active: true,
      startX: event.pageX - track.offsetLeft,
      scrollLeft: track.scrollLeft,
    };
  };

  const handleSliderMouseMove = (event: React.MouseEvent<HTMLDivElement>) => {
    const track = sliderRef.current;
    if (!track || !dragRef.current.active) return;
    event.preventDefault();
    const x = event.pageX - track.offsetLeft;
    const walk = (x - dragRef.current.startX) * 1.25;
    track.scrollLeft = dragRef.current.scrollLeft - walk;
  };

  const stopSliderDrag = () => {
    dragRef.current.active = false;
  };

  const handleStartCycling = () => {
    if (ridingOut) return;
    setRidingOut(true);
    timerRef.current = window.setTimeout(() => {
      onStartCycling();
    }, 820);
  };

  return (
    <div className="landing-page" ref={pageRef}>
      {/* Sticky top navbar */}
      <header className="landing-header">
        <button
          className="landing-brand landing-brand-btn"
          onClick={() => scrollToSection("home")}
          type="button"
        >
          <span className="landing-brand-icon" aria-hidden="true">
            <Icon name="bike" />
          </span>
          <span className="landing-brand-name">DeliveryDash</span>
        </button>

        <nav className="landing-nav" aria-label="Landing navigation">
          <button
            className={`landing-nav-link${activeNav === "home" ? " landing-nav-link--active" : ""}`}
            onClick={() => scrollToSection("home")}
            type="button"
          >
            Home
          </button>
          <button
            className={`landing-nav-link${activeNav === "features" ? " landing-nav-link--active" : ""}`}
            onClick={() => scrollToSection("features")}
            type="button"
          >
            Features
          </button>
          <button
            className={`landing-nav-link${activeNav === "about" ? " landing-nav-link--active" : ""}`}
            onClick={() => scrollToSection("about")}
            type="button"
          >
            About
          </button>
          {!isLoggedIn && (
            <button
              className="landing-cta-top"
              onClick={onLoginClick}
              type="button"
            >
              Login
            </button>
          )}
        </nav>
      </header>

      {/* Section 1: Home / Hero */}
      <section className="landing-home" id="home" ref={homeRef}>
        {/* Subtle decorative background arches */}
        <img
          alt=""
          aria-hidden="true"
          className="landing-ring landing-ring-left"
          src={ringImg}
        />
        <img
          alt=""
          aria-hidden="true"
          className="landing-ring landing-ring-right"
          src={ringImg}
        />

        {/* Center hero section */}
        <main className="landing-hero">
          <h1 className="landing-title">
            Delivery<span className="landing-title-accent">Dash</span>
          </h1>
          <p className="landing-subtitle">Ride healthy, Deliver your way</p>
          <p className="landing-desc">
            Monitor your cycling activity with real-time heart-rate and
            performance insights, powered by IoT sensors
          </p>
          <div className="landing-cta-wrap">
            <button
              className="landing-cta-main"
              disabled={ridingOut}
              onClick={handleStartCycling}
              type="button"
            >
              Start cycling
            </button>
          </div>
          <button
            className="landing-scroll-hint"
            onClick={() => scrollToSection("features")}
            type="button"
          >
            <span>Scroll down for detail</span>
            <svg
              aria-hidden="true"
              className="landing-scroll-arrow"
              fill="none"
              height="16"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              viewBox="0 0 24 24"
              width="16"
            >
              <path d="M12 5v14" />
              <path d="m19 12-7 7-7-7" />
            </svg>
          </button>
        </main>

        {/* Animated bottom illustration scene */}
        <div className="landing-scene" aria-hidden="true">
          {/* City skyline layer (rises from bottom) */}
          <div className="landing-skyline">
            <img
              alt=""
              className="landing-building landing-b-1"
              src={buildingTriple}
            />
            <img
              alt=""
              className="landing-building landing-b-2"
              src={buildingAntenna}
            />
            <img
              alt=""
              className="landing-building landing-b-3"
              src={buildingTriple}
            />
            <img
              alt=""
              className="landing-building landing-b-4"
              src={buildingSlant}
            />
            <img
              alt=""
              className="landing-building landing-b-5"
              src={buildingEmpire}
            />
            <img
              alt=""
              className="landing-building landing-b-6"
              src={buildingAntenna}
            />
            <img
              alt=""
              className="landing-building landing-b-7"
              src={buildingSlant}
            />
          </div>

          {/* Foliage / bushes layer (rises from bottom) */}
          <div className="landing-bushes">
            <img
              alt=""
              className="landing-bush landing-bush-1"
              src={bushLeft}
            />
            <img
              alt=""
              className="landing-bush landing-bush-2"
              src={bushWide}
            />
            <img
              alt=""
              className="landing-bush landing-bush-3"
              src={bushWide}
            />
            <img
              alt=""
              className="landing-bush landing-bush-4"
              src={bushTall}
            />
            <img
              alt=""
              className="landing-bush landing-bush-5"
              src={bushRight}
            />
          </div>

          {/* Gentle sloping green hill */}
          <div className="landing-hill" />

          {/* Cyclist gliding in from the left, then riding out to the right on Start cycling */}
          <img
            alt=""
            className={`landing-cyclist${ridingOut ? " landing-cyclist--rideout" : ""}`}
            src={cyclistImg}
          />

          {/* Solid dark ground strip */}
          <div className="landing-ground" />
        </div>
      </section>

      {/* Section 2: Features (Swipeable / Scrollable Carousel) */}
      <section
        className={`landing-features${featuresVisible ? " landing-features--visible" : ""}`}
        id="features"
        ref={featuresRef}
      >
        <div className="landing-features-head">
          <div>
            <span className="landing-features-kicker">Features</span>
            <h2 className="landing-features-title">
              Smart tools for every <span className="landing-title-accent">ride</span>
            </h2>
            <p className="landing-features-sub">
              Swipe or use the arrows to explore how DeliveryDash tracks your
              health, cycling performance, and personal progress.
            </p>
          </div>

          <div className="landing-features-controls">
            <span className="landing-features-counter">
              0{activeSlide + 1} / 0{FEATURE_SLIDES.length}
            </span>
            <button
              aria-label="Previous feature"
              className="landing-slider-btn"
              disabled={activeSlide === 0}
              onClick={() => scrollToSlide(activeSlide - 1)}
              type="button"
            >
              ←
            </button>
            <button
              aria-label="Next feature"
              className="landing-slider-btn"
              disabled={activeSlide === FEATURE_SLIDES.length - 1}
              onClick={() => scrollToSlide(activeSlide + 1)}
              type="button"
            >
              →
            </button>
          </div>
        </div>

        <div
          className="landing-features-track"
          onMouseDown={handleSliderMouseDown}
          onMouseLeave={stopSliderDrag}
          onMouseMove={handleSliderMouseMove}
          onMouseUp={stopSliderDrag}
          onScroll={handleSliderScroll}
          ref={sliderRef}
        >
          {FEATURE_SLIDES.map((feature, index) => (
            <article
              className={`landing-feature-card${activeSlide === index ? " landing-feature-card--active" : ""}`}
              key={feature.id}
            >
              <div className="landing-feature-visual">
                <img
                  alt={feature.title}
                  className="landing-feature-shot"
                  draggable={false}
                  src={feature.image}
                />
                <div className="landing-feature-visual-overlay" />
                <span className="landing-feature-tag">{feature.tag}</span>
              </div>

              <div className="landing-feature-body">
                <div className="landing-feature-icon" aria-hidden="true">
                  <Icon name={feature.icon} size={20} />
                </div>
                <h3>{feature.title}</h3>
                <p>{feature.description}</p>
                <div className="landing-feature-chips">
                  {feature.highlights.map((chip) => (
                    <span className="landing-feature-chip" key={chip}>
                      {chip}
                    </span>
                  ))}
                </div>
              </div>
            </article>
          ))}
        </div>

        <div className="landing-features-dots" role="tablist" aria-label="Feature slides">
          {FEATURE_SLIDES.map((feature, index) => (
            <button
              aria-label={`View ${feature.title}`}
              aria-selected={activeSlide === index}
              className={`landing-dot${activeSlide === index ? " landing-dot--active" : ""}`}
              key={feature.id}
              onClick={() => scrollToSlide(index)}
              role="tab"
              type="button"
            />
          ))}
        </div>
      </section>

      {/* Section 3: About Us (10 Team Members Grid) */}
      <section
        className={`landing-about${aboutVisible ? " landing-about--visible" : ""}`}
        id="about"
        ref={aboutRef}
      >
        <div className="landing-about-inner">
          <div className="landing-about-head">
            <span className="landing-features-kicker landing-about-kicker">
              About Us
            </span>
            <h2 className="landing-about-title">
              Meet the Team Behind{" "}
              <span className="landing-title-accent">DeliveryDash</span>
            </h2>
            <p className="landing-about-sub">
              A team of 10 passionate individuals building smarter and healthier
              cycling experiences through technology.
            </p>
          </div>

          <div className="landing-team-card">
            <div className="landing-team-grid">
              {TEAM_MEMBERS.map((member) => (
                <div className="landing-member" key={member.id}>
                  <div className="landing-member-avatar">
                    {member.photo ? (
                      <img alt={member.name} src={member.photo} />
                    ) : (
                      <span className="landing-member-empty" aria-hidden="true">
                        <Icon name="profile" size={32} />
                      </span>
                    )}
                  </div>
                  <strong className="landing-member-name">{member.name}</strong>
                  <span className="landing-member-role">{member.role}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Dark Compact Footer */}
      <footer className="landing-footer">
        <div className="landing-footer-inner">
          <div className="landing-footer-top">
            <div className="landing-footer-brand">
              <div className="landing-footer-logo">
                <span className="landing-footer-icon" aria-hidden="true">
                  <Icon name="bike" size={18} />
                </span>
                <strong>DeliveryDash</strong>
              </div>
              <p>Ride healthy, Deliver your way</p>
            </div>

            <div className="landing-footer-col">
              <h4>Contact</h4>
              <span>+62 812-3456-7890</span>
              <span>Indonesia</span>
            </div>

            <div className="landing-footer-col">
              <h4>Created By</h4>
              <span>DeliveryDash IoT Team</span>
              <span>IoT Cycling Project</span>
            </div>

            <div className="landing-footer-col">
              <h4>Email</h4>
              <a href="mailto:deliverydash.iot@gmail.com">
                deliverydash.iot@gmail.com
              </a>
            </div>

            <div className="landing-footer-col">
              <h4>Explore</h4>
              <button onClick={() => scrollToSection("home")} type="button">
                Home
              </button>
              <button onClick={() => scrollToSection("features")} type="button">
                Features
              </button>
              <button onClick={() => scrollToSection("about")} type="button">
                About
              </button>
            </div>
          </div>

          <div className="landing-footer-divider" />

          <div className="landing-footer-bottom">
            <div className="landing-footer-socials" aria-label="Social media">
              <a
                aria-label="Instagram"
                className="landing-social-btn"
                href="#about"
                onClick={(e) => e.preventDefault()}
                title="Instagram"
              >
                <svg fill="none" height="15" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.9" viewBox="0 0 24 24" width="15">
                  <rect height="20" rx="5" ry="5" width="20" x="2" y="2" />
                  <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                  <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
                </svg>
              </a>
              <a
                aria-label="GitHub"
                className="landing-social-btn"
                href="#about"
                onClick={(e) => e.preventDefault()}
                title="GitHub"
              >
                <svg fill="none" height="15" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.9" viewBox="0 0 24 24" width="15">
                  <path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22" />
                </svg>
              </a>
              <a
                aria-label="LinkedIn"
                className="landing-social-btn"
                href="#about"
                onClick={(e) => e.preventDefault()}
                title="LinkedIn"
              >
                <svg fill="none" height="15" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.9" viewBox="0 0 24 24" width="15">
                  <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
                  <rect height="12" width="4" x="2" y="9" />
                  <circle cx="4" cy="4" r="2" />
                </svg>
              </a>
              <a
                aria-label="YouTube"
                className="landing-social-btn"
                href="#about"
                onClick={(e) => e.preventDefault()}
                title="YouTube"
              >
                <svg fill="none" height="15" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.9" viewBox="0 0 24 24" width="15">
                  <path d="M22.54 6.42a2.78 2.78 0 0 0-1.94-2C18.88 4 12 4 12 4s-6.88 0-8.6.46a2.78 2.78 0 0 0-1.94 2A29 29 0 0 0 1 11.75a29 29 0 0 0 .46 5.33A2.78 2.78 0 0 0 3.4 19c1.72.46 8.6.46 8.6.46s6.88 0 8.6-.46a2.78 2.78 0 0 0 1.94-2 29 29 0 0 0 .46-5.25 29 29 0 0 0-.46-5.33z" />
                  <polygon points="9.75 15.02 15.5 11.75 9.75 8.48 9.75 15.02" />
                </svg>
              </a>
              <a
                aria-label="Email"
                className="landing-social-btn"
                href="mailto:deliverydash.iot@gmail.com"
                title="Email"
              >
                <svg fill="none" height="15" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.9" viewBox="0 0 24 24" width="15">
                  <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                  <polyline points="22,6 12,13 2,6" />
                </svg>
              </a>
            </div>
            <p className="landing-footer-copy">
              © 2026 DeliveryDash. All rights reserved.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
