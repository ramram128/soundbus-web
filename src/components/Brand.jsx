import { BusFront } from "lucide-react";

export function Brand() {
  return (
    <a href="#/" className="brand" aria-label="Sound Bus home">
      <span className="brand-icon"><BusFront size={21} /></span>
      <span>sound<span>bus</span></span>
    </a>
  );
}
