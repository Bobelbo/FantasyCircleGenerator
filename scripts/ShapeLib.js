import { SVG } from "@svgdotjs/svg.js";
/**
 *  Librairie de formes SVG pour le render
 */
const Shapes = {
    Circle : (draw, sz) => {
        return draw.circle(sz, sz);
    },
    Polygon: (draw, sz, sd) => {
        const polyMap = polygon([sz, sz], sd, sz / 2);;
        return draw.polygon(polyMap);
    },
    Star: (draw, sz, pt) => {
        sz = sz * 1.5
        const sf = sz / 10;
        const polyMap = `${sz / 2},0 ${sf * 6},${sf * 4} ${sz},${sz / 2} ${sf * 6},${sf * 6} ${sz / 2},${sz} ${sf * 4},${sf * 6} 0,${sz / 2} ${sf * 4}, ${sf * 4}`;
        return draw.polygon(polyMap);
    },
};

// Varun Vachhar on codepen
function range(count) {
    return Array.from(Array(count).keys());
  }
  
  function degreesToRadians(angleInDegrees) {
    return (Math.PI * angleInDegrees) / 180;
  }

function pts(sideCount, radius) {
    const angle = 360 / sideCount;
    const vertexIndices = range(sideCount);
    const offsetDeg = 90 - ((180 - angle) / 2);
    const offset = degreesToRadians(offsetDeg);
  
    return vertexIndices.map((index) => {
      return {
        theta: offset + degreesToRadians(angle * index),
        r: radius,
      };
    });
  }

function polygon([cx, cy], sideCount, radius) {
    return pts(sideCount, radius)
      .map(({ r, theta }) => [
        cx + r * Math.cos(theta), 
        cy + r * Math.sin(theta),
      ])
      .join(' '); 
  }
// -----


const getSupportedShapes = () => {
    return Object.keys(Shapes);
};

const ShapeLib = {
    getSupportedShapes,
    Shapes,
};

export default ShapeLib;