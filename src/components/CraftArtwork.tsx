import React, { useState } from 'react';

interface CraftArtworkProps {
  artworkKey: string;
  title: string;
  imageDataUrl?: string;
  className?: string;
  aspectClass?: string;
}

export const CraftArtwork: React.FC<CraftArtworkProps> = ({
  artworkKey,
  title,
  imageDataUrl,
  className = '',
  aspectClass = 'aspect-[4/3]',
}) => {
  const [imgError, setImgError] = useState(false);

  if (imageDataUrl && !imgError) {
    return (
      <div className={`relative overflow-hidden bg-[#EFECE6] ${aspectClass} ${className}`}>
        <img
          src={imageDataUrl}
          alt={title}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-[#EFECE6] ${aspectClass} ${className}`}>
      {renderBespokeSvg(artworkKey, title)}
    </div>
  );
};

function renderBespokeSvg(key: string, title: string) {
  switch (key) {
    case 'hero-atelier':
      return (
        <svg viewBox="0 0 800 500" className="h-full w-full" role="img" aria-label={title}>
          <defs>
            <linearGradient id="bgWall" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#F4EFE6" />
              <stop offset="55%" stopColor="#E9E2D4" />
              <stop offset="100%" stopColor="#DED4C3" />
            </linearGradient>
            <linearGradient id="sunBeam" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FFFDF8" stopOpacity="0.65" />
              <stop offset="100%" stopColor="#FFFDF8" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="cobaltGlaze" x1="0" y1="0" x2="0.8" y2="1">
              <stop offset="0%" stopColor="#2A4D7A" />
              <stop offset="50%" stopColor="#1E3A5F" />
              <stop offset="100%" stopColor="#12243B" />
            </linearGradient>
            <linearGradient id="teakBench" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#7C5638" />
              <stop offset="100%" stopColor="#583B24" />
            </linearGradient>
          </defs>
          <rect width="800" height="500" fill="url(#bgWall)" />
          {/* Sunlight window shadow */}
          <polygon points="0,0 440,0 640,500 120,500" fill="url(#sunBeam)" />
          {/* Arched Rajasthani niche */}
          <path d="M90,340 L90,145 Q90,75 180,65 Q270,75 270,145 L270,340 Z" fill="#E3DACB" />
          <path d="M108,340 L108,152 Q108,96 180,88 Q252,96 252,152 L252,340 Z" fill="#EFE9DE" />
          {/* Workbench */}
          <rect x="0" y="330" width="800" height="170" fill="url(#teakBench)" />
          <line x1="0" y1="330" x2="800" y2="330" stroke="#9A714E" strokeWidth="3" />
          {/* Pedestal Urn (Center Focal) */}
          <ellipse cx="450" cy="368" rx="95" ry="16" fill="#3B2616" opacity="0.32" />
          <path d="M405,360 C355,330 345,235 385,175 C400,152 412,135 410,110 L490,110 C488,135 500,152 515,175 C555,235 545,330 495,360 Z" fill="#F9F7F1" stroke="#1E3A5F" strokeWidth="2.5" />
          <ellipse cx="450" cy="110" rx="40" ry="9" fill="#1E3A5F" />
          <path d="M372,225 Q450,255 528,225" fill="none" stroke="#1E3A5F" strokeWidth="3" />
          <path d="M368,255 Q450,285 532,255" fill="none" stroke="#2F8F9D" strokeWidth="2.5" />
          {/* Botanical Jaipur floral lotus motifs on urn */}
          <g fill="none" stroke="#1E3A5F" strokeWidth="2.2">
            <path d="M450,185 C436,205 438,224 450,234 C462,224 464,205 450,185 Z" fill="#2A4D7A" opacity="0.88" />
            <path d="M450,234 C426,216 408,214 402,224 C414,238 435,240 450,234 Z" fill="#2F8F9D" opacity="0.82" />
            <path d="M450,234 C474,216 492,214 498,224 C486,238 465,240 450,234 Z" fill="#2F8F9D" opacity="0.82" />
            <circle cx="410" cy="292" r="14" stroke="#1E3A5F" />
            <circle cx="450" cy="300" r="16" stroke="#1E3A5F" />
            <circle cx="490" cy="292" r="14" stroke="#1E3A5F" />
          </g>
          {/* Secondary cobalt glazed jar */}
          <ellipse cx="220" cy="360" rx="58" ry="11" fill="#3B2616" opacity="0.3" />
          <path d="M185,354 C162,325 162,265 190,230 L250,230 C278,265 278,325 255,354 Z" fill="url(#cobaltGlaze)" />
          <ellipse cx="220" cy="230" rx="30" ry="7" fill="#142944" />
          <path d="M174,280 Q220,295 266,280" fill="none" stroke="#EFECE6" strokeWidth="2.5" strokeDasharray="6 6" />
          {/* Brass carving tools & pigment bowls */}
          <ellipse cx="635" cy="365" rx="46" ry="12" fill="#A67C2E" />
          <ellipse cx="635" cy="361" rx="38" ry="9" fill="#1E3A5F" />
          <ellipse cx="705" cy="382" rx="36" ry="10" fill="#B68932" />
          <ellipse cx="705" cy="379" rx="28" ry="7" fill="#2F8F9D" />
          <line x1="560" y1="408" x2="725" y2="432" stroke="#D4B475" strokeWidth="5" strokeLinecap="round" />
          <line x1="575" y1="428" x2="710" y2="450" stroke="#362417" strokeWidth="4" strokeLinecap="round" />
        </svg>
      );

    case 'blue-pottery-urn':
    case 'blue-pottery-gift':
      return (
        <svg viewBox="0 0 400 300" className="h-full w-full" role="img" aria-label={title}>
          <rect width="400" height="300" fill="#F2EFE8" />
          <rect x="40" y="236" width="320" height="64" fill="#E6E0D4" />
          <ellipse cx="200" cy="242" rx="72" ry="12" fill="#C9C0B0" />
          {/* Urn Silhouette */}
          <path d="M168,236 C126,204 122,128 156,82 C168,66 172,54 170,40 L230,40 C228,54 232,66 244,82 C278,128 274,204 232,236 Z" fill="#FAF8F2" stroke="#1E3A5F" strokeWidth="2" />
          <ellipse cx="200" cy="40" rx="30" ry="6" fill="#1E3A5F" />
          <path d="M150,92 Q200,112 250,92" fill="none" stroke="#1E3A5F" strokeWidth="2.5" />
          <path d="M140,145 Q200,170 260,145" fill="none" stroke="#2F8F9D" strokeWidth="2" />
          <path d="M152,198 Q200,218 248,198" fill="none" stroke="#1E3A5F" strokeWidth="2.5" />
          {/* Floral Petals */}
          <path d="M200,112 C188,126 190,142 200,150 C210,142 212,126 200,112 Z" fill="#1E3A5F" />
          <path d="M200,150 C180,136 164,136 160,145 C170,156 188,156 200,150 Z" fill="#2F8F9D" />
          <path d="M200,150 C220,136 236,136 240,145 C230,156 212,156 200,150 Z" fill="#2F8F9D" />
          <circle cx="170" cy="180" r="9" fill="none" stroke="#1E3A5F" strokeWidth="2" />
          <circle cx="200" cy="186" r="10" fill="none" stroke="#A67C2E" strokeWidth="2" />
          <circle cx="230" cy="180" r="9" fill="none" stroke="#1E3A5F" strokeWidth="2" />
        </svg>
      );

    case 'dhokra-brass-bull':
      return (
        <svg viewBox="0 0 400 300" className="h-full w-full" role="img" aria-label={title}>
          <rect width="400" height="300" fill="#EFECE6" />
          <rect x="0" y="232" width="400" height="68" fill="#E3DDD1" />
          <ellipse cx="200" cy="240" rx="102" ry="14" fill="#BFB6A4" />
          {/* Pedestal */}
          <rect x="122" y="218" width="156" height="16" rx="4" fill="#7D5C23" />
          {/* Stylized Bastar Bull */}
          <path d="M138,218 L146,168 L136,144 Q142,118 175,118 L242,118 Q268,118 272,148 L266,218 L248,218 L248,176 L160,176 L156,218 Z" fill="#B68932" stroke="#5A4013" strokeWidth="2" />
          {/* Hump & Head */}
          <path d="M214,118 Q236,88 262,112 L292,102 Q305,112 288,134 L268,144 Z" fill="#C4973D" stroke="#5A4013" strokeWidth="2" />
          {/* Curved Brass Horns */}
          <path d="M262,106 Q254,66 286,58" fill="none" stroke="#A67C2E" strokeWidth="5.5" strokeLinecap="round" />
          <path d="M274,104 Q286,70 308,68" fill="none" stroke="#8C641D" strokeWidth="4.5" strokeLinecap="round" />
          {/* Coiled wax-wire spiral motif */}
          <circle cx="195" cy="146" r="18" fill="none" stroke="#5A4013" strokeWidth="2" strokeDasharray="3 3" />
          <circle cx="195" cy="146" r="10" fill="none" stroke="#E8C77B" strokeWidth="2" />
          <path d="M158,132 L252,132 M158,160 L252,160" stroke="#E8C77B" strokeWidth="2" strokeDasharray="4 4" />
        </svg>
      );

    case 'ajrakh-textile-stole':
      return (
        <svg viewBox="0 0 400 300" className="h-full w-full" role="img" aria-label={title}>
          <rect width="400" height="300" fill="#F2EFE8" />
          <rect x="0" y="236" width="400" height="64" fill="#E6E0D3" />
          {/* Folded Indigo & Madder Textile */}
          <rect x="75" y="42" width="250" height="205" rx="6" fill="#1D3557" />
          <rect x="88" y="55" width="224" height="179" fill="none" stroke="#F4EFE6" strokeWidth="2" strokeDasharray="6 4" />
          <rect x="102" y="69" width="196" height="151" fill="#9E3B2E" opacity="0.88" />
          {/* Ajrakh Star Geometry */}
          {[140, 200, 260].map((cx) =>
            [110, 170].map((cy) => (
              <g key={`${cx}-${cy}`} transform={`translate(${cx},${cy})`}>
                <polygon points="0,-20 6,-6 20,0 6,6 0,20 -6,6 -20,0 -6,-6" fill="#F4EFE6" />
                <circle cx="0" cy="0" r="5" fill="#1D3557" />
              </g>
            )),
          )}
          {/* Fringe */}
          {Array.from({ length: 18 }).map((_, i) => (
            <line
              key={i}
              x1={84 + i * 13.5}
              y1="247"
              x2={84 + i * 13.5}
              y2="262"
              stroke="#C9BFA9"
              strokeWidth="2"
            />
          ))}
        </svg>
      );

    case 'channapatna-bowls':
      return (
        <svg viewBox="0 0 400 300" className="h-full w-full" role="img" aria-label={title}>
          <rect width="400" height="300" fill="#F2EFE8" />
          <rect x="0" y="226" width="400" height="74" fill="#E5DFD2" />
          {/* Large Saffron Bowl */}
          <ellipse cx="168" cy="235" rx="95" ry="14" fill="#C2B9A7" />
          <path d="M78,156 C78,225 118,236 168,236 C218,236 258,225 258,156 Z" fill="#C67D24" />
          <ellipse cx="168" cy="156" rx="90" ry="18" fill="#E5A243" />
          <ellipse cx="168" cy="158" rx="76" ry="12" fill="#8C4E10" />
          <path d="M84,185 Q168,204 252,185" fill="none" stroke="#EFE6D5" strokeWidth="3" />
          {/* Smaller Indigo Bowl */}
          <ellipse cx="278" cy="245" rx="64" ry="10" fill="#BFB6A3" />
          <path d="M220,188 C220,236 244,244 278,244 C312,244 336,236 336,188 Z" fill="#1E3A5F" />
          <ellipse cx="278" cy="188" rx="58" ry="12" fill="#2E5689" />
          <ellipse cx="278" cy="190" rx="46" ry="8" fill="#13253E" />
          <path d="M225,212 Q278,225 331,212" fill="none" stroke="#C67D24" strokeWidth="2.5" />
        </svg>
      );

    case 'pattachitra-scroll':
      return (
        <svg viewBox="0 0 400 300" className="h-full w-full" role="img" aria-label={title}>
          <rect width="400" height="300" fill="#EFECE6" />
          {/* Tussar Scroll */}
          <rect x="70" y="30" width="260" height="240" fill="#F3ECE0" stroke="#A63A2B" strokeWidth="8" />
          <rect x="86" y="46" width="228" height="208" fill="#A63A2B" />
          <rect x="96" y="56" width="208" height="188" fill="#FAF4E8" />
          {/* Sacred Tree & Birds Motif */}
          <path d="M200,224 L200,115" stroke="#233D4D" strokeWidth="5" strokeLinecap="round" />
          <path d="M200,168 Q164,148 144,126 M200,152 Q236,134 254,114 M200,130 Q176,105 162,84 M200,126 Q226,104 238,84" fill="none" stroke="#233D4D" strokeWidth="3" />
          <circle cx="144" cy="120" r="14" fill="#A63A2B" />
          <circle cx="254" cy="110" r="14" fill="#A63A2B" />
          <circle cx="200" cy="92" r="18" fill="#C67D24" />
          <circle cx="162" cy="84" r="10" fill="#2F8F9D" />
          <circle cx="238" cy="84" r="10" fill="#2F8F9D" />
          {/* Decorative Lotus Border Dots */}
          {Array.from({ length: 11 }).map((_, i) => (
            <circle key={i} cx={90 + i * 22} cy="38" r="3" fill="#F3ECE0" />
          ))}
        </svg>
      );

    case 'trash-seaglass-lamp':
      return (
        <svg viewBox="0 0 400 300" className="h-full w-full" role="img" aria-label={title}>
          <rect width="400" height="300" fill="#ECEAE3" />
          {/* Ambient glow */}
          <radialGradient id="lampGlow" cx="50%" cy="55%" r="42%">
            <stop offset="0%" stopColor="#F5D076" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#ECEAE3" stopOpacity="0" />
          </radialGradient>
          <rect width="400" height="300" fill="url(#lampGlow)" />
          {/* Cord & Driftwood collar */}
          <line x1="200" y1="0" x2="200" y2="54" stroke="#4A3728" strokeWidth="4" />
          <rect x="170" y="54" width="60" height="18" rx="4" fill="#7D5D42" />
          {/* Recycled Sea-Glass Mosaic Shade */}
          <path d="M172,72 L116,204 Q200,224 284,204 L228,72 Z" fill="#2F8F9D" opacity="0.86" stroke="#B87333" strokeWidth="3" />
          {/* Copper Wire Cage Lattice */}
          <path d="M150,125 Q200,142 250,125 M132,168 Q200,188 268,168" fill="none" stroke="#B87333" strokeWidth="2.5" />
          <line x1="200" y1="72" x2="200" y2="212" stroke="#B87333" strokeWidth="2" />
          <line x1="184" y1="72" x2="152" y2="208" stroke="#B87333" strokeWidth="2" />
          <line x1="216" y1="72" x2="248" y2="208" stroke="#B87333" strokeWidth="2" />
          {/* Warm Bulb */}
          <circle cx="200" cy="182" r="14" fill="#FFF3C4" />
        </svg>
      );

    case 'trash-copper-medallion':
      return (
        <svg viewBox="0 0 400 300" className="h-full w-full" role="img" aria-label={title}>
          <rect width="400" height="300" fill="#F0EDE6" />
          <circle cx="200" cy="150" r="105" fill="#A44A3F" stroke="#7A3229" strokeWidth="6" />
          <circle cx="200" cy="150" r="88" fill="none" stroke="#D99B52" strokeWidth="3" strokeDasharray="8 5" />
          <circle cx="200" cy="150" r="56" fill="#8E3B31" stroke="#D99B52" strokeWidth="2.5" />
          {Array.from({ length: 12 }).map((_, i) => {
            const angle = (i * Math.PI) / 6;
            const x1 = 200 + Math.cos(angle) * 28;
            const y1 = 150 + Math.sin(angle) * 28;
            const x2 = 200 + Math.cos(angle) * 84;
            const y2 = 150 + Math.sin(angle) * 84;
            return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#E4B06A" strokeWidth="2.5" />;
          })}
          <circle cx="200" cy="150" r="22" fill="#D99B52" />
        </svg>
      );

    case 'madhubani-painting':
      return (
        <svg viewBox="0 0 400 300" className="h-full w-full" role="img" aria-label={title}>
          <rect width="400" height="300" fill="#FAF3E3" />
          {/* Double Kachni Outer Border */}
          <rect x="28" y="20" width="344" height="260" fill="none" stroke="#C85A32" strokeWidth="6" />
          <rect x="38" y="30" width="324" height="240" fill="none" stroke="#231F20" strokeWidth="2" />
          <rect x="46" y="38" width="308" height="224" fill="#FFF9EC" stroke="#B8860B" strokeWidth="2.5" />
          {/* Corner Lotus Medallions */}
          {[
            [68, 58],
            [332, 58],
            [68, 242],
            [332, 242],
          ].map(([cx, cy], idx) => (
            <g key={idx} transform={`translate(${cx},${cy})`}>
              <circle r="14" fill="#C85A32" opacity="0.2" stroke="#231F20" strokeWidth="1.5" />
              <circle r="6" fill="#B8860B" />
            </g>
          ))}
          {/* Central Sacred Lotus & Paired Mithila Peacocks */}
          <circle cx="200" cy="150" r="64" fill="none" stroke="#C85A32" strokeWidth="2.5" strokeDasharray="4 3" />
          <path d="M200,92 C180,124 180,160 200,180 C220,160 220,124 200,92 Z" fill="#C85A32" stroke="#231F20" strokeWidth="2" />
          <path d="M200,180 C166,156 144,140 132,150 C142,172 172,182 200,180 Z" fill="#B8860B" stroke="#231F20" strokeWidth="2" />
          <path d="M200,180 C234,156 256,140 268,150 C258,172 228,182 200,180 Z" fill="#B8860B" stroke="#231F20" strokeWidth="2" />
          <path d="M118,124 Q145,96 164,120 Q140,148 118,124 Z" fill="#1D3557" stroke="#231F20" strokeWidth="1.5" />
          <path d="M282,124 Q255,96 236,120 Q260,148 282,124 Z" fill="#1D3557" stroke="#231F20" strokeWidth="1.5" />
          <circle cx="200" cy="144" r="10" fill="#FAF3E3" stroke="#231F20" strokeWidth="2" />
          <path d="M168,214 Q200,196 232,214" fill="none" stroke="#231F20" strokeWidth="2" />
        </svg>
      );

    case 'upcycled-textile-bag':
      return (
        <svg viewBox="0 0 400 300" className="h-full w-full" role="img" aria-label={title}>
          <rect width="400" height="300" fill="#F2ECE2" />
          <rect x="0" y="236" width="400" height="64" fill="#E6DDD0" />
          {/* Braided Cotton Tote Handles */}
          <path d="M150,95 C150,36 250,36 250,95" fill="none" stroke="#7C5638" strokeWidth="10" strokeLinecap="round" />
          <path d="M150,95 C150,36 250,36 250,95" fill="none" stroke="#FAF6F0" strokeWidth="3" strokeDasharray="6 6" />
          {/* Upcycled Katran Patchwork Tote Body */}
          <path d="M108,92 L292,92 L308,242 Q200,256 92,242 Z" fill="#1D3557" stroke="#231F20" strokeWidth="2" />
          {/* Patchwork Panels */}
          <polygon points="108,92 200,92 200,165 100,165" fill="#C85A32" opacity="0.92" />
          <polygon points="200,92 292,92 300,165 200,165" fill="#2F6F5E" opacity="0.88" />
          <polygon points="100,165 215,165 215,246 92,242" fill="#1D3557" />
          <polygon points="215,165 300,165 308,242 215,246" fill="#B8860B" opacity="0.86" />
          {/* Hand Kantha Stitching Lines */}
          <line x1="100" y1="165" x2="300" y2="165" stroke="#FAF6F0" strokeWidth="2.5" strokeDasharray="6 4" />
          <line x1="200" y1="92" x2="200" y2="165" stroke="#FAF6F0" strokeWidth="2.5" strokeDasharray="6 4" />
          <line x1="215" y1="165" x2="215" y2="246" stroke="#FAF6F0" strokeWidth="2.5" strokeDasharray="6 4" />
          {/* Recycled Brass Rivets */}
          <circle cx="138" cy="108" r="5" fill="#B8860B" stroke="#231F20" strokeWidth="1.5" />
          <circle cx="262" cy="108" r="5" fill="#B8860B" stroke="#231F20" strokeWidth="1.5" />
          {/* Ajrakh Star Motif on Indigo Patch */}
          <g transform="translate(155,205)">
            <polygon points="0,-16 5,-5 16,0 5,5 0,16 -5,5 -16,0 -5,-5" fill="#FAF6F0" />
            <circle cx="0" cy="0" r="4" fill="#C85A32" />
          </g>
        </svg>
      );

    case 'artisan-metalsmith':
    case 'artisan-weaver':
    case 'artisan-woodcarver':
    case 'artisan-painter':
    case 'artisan-upcycler':
    case 'artisan-madhubani':
    default: {
      const tunicColor =
        key === 'artisan-metalsmith'
          ? '#8B5A2B'
          : key === 'artisan-weaver'
            ? '#1D3557'
            : key === 'artisan-woodcarver'
              ? '#B8860B'
              : key === 'artisan-painter'
                ? '#A63A2B'
                : key === 'artisan-upcycler'
                  ? '#2F6F5E'
                  : key === 'artisan-madhubani'
                    ? '#C85A32'
                    : '#1E3A5F';
      const propColor =
        key === 'artisan-upcycler' ? '#2F8F9D' : key === 'artisan-madhubani' ? '#C85A32' : '#B8860B';

      return (
        <svg viewBox="0 0 400 300" className="h-full w-full" role="img" aria-label={title}>
          <rect width="400" height="300" fill="#EAE5DB" />
          <path d="M55,300 L55,115 Q55,45 200,45 Q345,45 345,115 L345,300 Z" fill="#DED7C8" />
          {/* Silhouette bust */}
          <circle cx="200" cy="120" r="36" fill="#231F20" />
          <path d="M132,260 C134,195 164,172 200,172 C236,172 266,195 268,260 Z" fill={tunicColor} />
          <path d="M174,175 L200,210 L226,175" fill="none" stroke="#FAF6F0" strokeWidth="4" />
          {/* Craft Vessel / Studio Accent beside maker */}
          <path d="M292,265 C276,250 278,215 294,196 L326,196 C342,215 344,250 328,265 Z" fill={propColor} />
          <rect x="40" y="260" width="320" height="40" fill="#7C5638" />
        </svg>
      );
    }
  }
}
