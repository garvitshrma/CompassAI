import { Compass } from "lucide-react";

export function Brand() {
  return <a className="brand" href="/" aria-label="Compass AI home">
    <span className="brand-icon"><Compass size={22} strokeWidth={1.7} /></span>
    <span>compass<span className="brand-ai"> / AI</span></span>
  </a>;
}
