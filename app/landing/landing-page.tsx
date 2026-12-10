"use client";

import { MotionConfig } from "motion/react";
import LandingDepartments from "./landing-departments";
import LandingFeatures from "./landing-features";
import LandingFooter from "./landing-footer";
import LandingHero from "./landing-hero";
import LandingNavbar from "./landing-navbar";
import LandingShowcase from "./landing-showcase";
import LandingTrust from "./landing-trust";
import ScrollAnimations from "./scroll-animations";
import SmoothScrollProvider from "./smooth-scroll-provider";
import "./landing.css";

export default function LandingPage() {
  return (
    <MotionConfig reducedMotion="user">
      <div className="landing-page">
        <SmoothScrollProvider />
        <ScrollAnimations />
        <LandingNavbar />
        <main id="main-content">
          <LandingHero />
          <LandingFeatures />
          <LandingDepartments />
          <LandingShowcase />
          <LandingTrust />
        </main>
        <LandingFooter />
      </div>
    </MotionConfig>
  );
}
