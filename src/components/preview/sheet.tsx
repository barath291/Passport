import { useEffect, useRef } from "react";
import { Scan, Maximize2 } from "lucide-react";
import {
  renderSheetToCanvas,
  outputSize,
  type Model,
} from "@/lib/export/render";
import { useText } from "@/components/layout/provider";
export function SheetPreview({ model }: { model: Model }) {
  const canvas = useRef<HTMLCanvasElement>(null),
    l = useText();
  useEffect(() => {
    const rendered = renderSheetToCanvas(model, { maxWidth: 1100 });
    const visible = canvas.current!;
    visible.width = rendered.width;
    visible.height = rendered.height;
    visible.getContext("2d")!.drawImage(rendered, 0, 0);
  }, [model]);
  const size = outputSize(model);
  return (
    <section className="panel preview-panel">
      <div className="panel-title">
        <h2>
          <Scan size={19} />
          {l("Sheet preview", "தாள் முன்னோட்டம்")}
        </h2>
        <span className="live-tag">
          <i />
          {l("Live", "நேரலை")}
        </span>
      </div>
      <div className="preview-stage">
        <canvas
          ref={canvas}
          aria-label={l("Print sheet preview", "அச்சுத் தாள் முன்னோட்டம்")}
          style={{ aspectRatio: size.widthMm + "/" + size.heightMm }}
        />
      </div>
      <div className="preview-caption">
        <span>
          <Maximize2 size={15} />
          {model.paper === "A4"
            ? "A4"
            : model.portraitFeed
              ? "4 × 6″"
              : "6 × 4″"}{" "}
          · {size.widthMm} × {size.heightMm} mm
        </span>
        <span>300 DPI</span>
      </div>
    </section>
  );
}
