import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Without this `next dev` writes a block of its own into AGENTS.md, which
  // holds the rules of this project.
  agentRules: false,
};

export default nextConfig;
