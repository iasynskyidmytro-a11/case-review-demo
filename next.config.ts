import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // AGENTS.md holds the rules of this project. Without this line `next dev`
  // writes a block of its own into that file.
  agentRules: false,
};

export default nextConfig;
