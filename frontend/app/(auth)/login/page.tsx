import { Github, Zap, Shield, BarChart3 } from "lucide-react";

const GITHUB_OAUTH_URL = `https://github.com/login/oauth/authorize?client_id=${process.env.NEXT_PUBLIC_GITHUB_CLIENT_ID}&scope=repo%20read:user`;

const features = [
  {
    icon: Zap,
    title: "Instant PR Analysis",
    description: "Every pull request analyzed automatically within 60 seconds of opening.",
  },
  {
    icon: Shield,
    title: "Security Scanning",
    description: "Detect hardcoded secrets, vulnerabilities, and risky patterns before merge.",
  },
  {
    icon: BarChart3,
    title: "Engineering Insights",
    description: "Track repository health, PR frequency, and team metrics over time.",
  },
];

export default function LoginPage() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-indigo-50 via-white to-purple-50 px-4">
      {/* Logo */}
      <div className="flex items-center gap-2 mb-10">
        <div className="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center">
          <Zap className="w-5 h-5 text-white" />
        </div>
        <span className="text-2xl font-bold text-gray-900">CodePilot AI</span>
      </div>

      {/* Hero */}
      <div className="text-center mb-10 max-w-lg">
        <h1 className="text-4xl font-bold text-gray-900 mb-4">
          AI-powered code review
          <span className="text-indigo-600"> for your team</span>
        </h1>
        <p className="text-lg text-gray-600">
          Connect your GitHub repositories and get instant, intelligent PR analysis powered by Gemini AI.
        </p>
      </div>

      {/* Sign in button */}
      <a
        href={GITHUB_OAUTH_URL}
        className="btn-primary text-base px-6 py-3 mb-12 shadow-md hover:shadow-lg transition-shadow"
      >
        <Github className="w-5 h-5" />
        Sign in with GitHub
      </a>

      {/* Features */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 max-w-2xl w-full">
        {features.map(({ icon: Icon, title, description }) => (
          <div key={title} className="card p-5 text-center">
            <div className="w-10 h-10 rounded-lg bg-indigo-50 flex items-center justify-center mx-auto mb-3">
              <Icon className="w-5 h-5 text-indigo-600" />
            </div>
            <h3 className="font-semibold text-gray-900 mb-1">{title}</h3>
            <p className="text-sm text-gray-500">{description}</p>
          </div>
        ))}
      </div>
    </main>
  );
}
