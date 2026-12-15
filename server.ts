import express from 'express';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';
import { createClient } from '@supabase/supabase-js';
import {
  createInterpretDesignHandler,
  createRefineDesignHandler,
  type AiDesignDependencies,
} from './server/aiDesignHandlers.ts';
import {
  createTranslateContentHandler,
  verifySupabasePrivateAccess,
  type AiTranslateDependencies,
} from './server/aiTranslateHandler.ts';
import { PRIVATE_CONTENT_ENTITY_TYPES } from './src/utils/translationUtils.ts';
import {
  SEED_ARTISANS,
  SEED_CUSTOM_REQUESTS,
  SEED_ORDERS,
  SEED_PRODUCTS,
} from './src/data/seedData.ts';
import type {
  Artisan,
  CustomOrderRequest,
  Order,
  OrderStatus,
  Product,
} from './src/types/craftmitra.ts';

dotenv.config({ path: ['.env.local', '.env'] });

interface DbState {
  artisans: Artisan[];
  products: Product[];
  orders: Order[];
  customRequests: CustomOrderRequest[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'craftmitra-db.json');

function ensureDb(): DbState {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    const initial: DbState = {
      artisans: SEED_ARTISANS,
      products: SEED_PRODUCTS,
      orders: SEED_ORDERS,
      customRequests: SEED_CUSTOM_REQUESTS,
    };
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf-8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as DbState;
    const artisans = parsed.artisans ?? [...SEED_ARTISANS];
    const products = parsed.products ?? [...SEED_PRODUCTS];
    let dirty = false;

    for (const seedArtisan of SEED_ARTISANS) {
      if (!artisans.some((a) => a.id === seedArtisan.id)) {
        artisans.push(seedArtisan);
        dirty = true;
      }
    }
    for (const seedProduct of SEED_PRODUCTS) {
      const existing = products.find((p) => p.id === seedProduct.id);
      if (!existing) {
        products.push(seedProduct);
        dirty = true;
      } else if (
        existing.threeDConfig?.shape === 'plate' &&
        seedProduct.threeDConfig.shape !== 'plate'
      ) {
        existing.threeDConfig.shape = seedProduct.threeDConfig.shape;
        dirty = true;
      }
    }

    const merged: DbState = {
      artisans,
      products,
      orders: parsed.orders ?? SEED_ORDERS,
      customRequests: parsed.customRequests ?? SEED_CUSTOM_REQUESTS,
    };
    if (dirty) {
      fs.writeFileSync(DB_FILE, JSON.stringify(merged, null, 2), 'utf-8');
    }
    return merged;
  } catch {
    const fallback: DbState = {
      artisans: SEED_ARTISANS,
      products: SEED_PRODUCTS,
      orders: SEED_ORDERS,
      customRequests: SEED_CUSTOM_REQUESTS,
    };
    fs.writeFileSync(DB_FILE, JSON.stringify(fallback, null, 2), 'utf-8');
    return fallback;
  }
}

function saveDb(state: DbState): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DB_FILE, JSON.stringify(state, null, 2), 'utf-8');
}

function getConfiguredGeminiModel(
  envVarName:
    | 'GEMINI_SEARCH_MODEL'
    | 'GEMINI_DESIGN_MODEL'
    | 'GEMINI_REFINE_MODEL'
    | 'GEMINI_TRANSLATE_MODEL',
  fallbackModel = 'gemini-4-hydrogen',
): string {
  const specific = process.env[envVarName]?.trim();
  if (specific) return specific;
  const shared = process.env.GEMINI_MODEL?.trim();
  return shared || fallbackModel;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/state', (_req, res) => {
    const db = ensureDb();
    res.json(db);
  });

  app.post('/api/artisans', (req, res) => {
    const db = ensureDb();
    const payload = req.body as Partial<Artisan>;
    if (!payload.name || !payload.workshopName || !payload.city || !payload.state) {
      res.status(400).json({ error: 'Name, workshop name, city, and state are required.' });
      return;
    }
    const newArtisan: Artisan = {
      id: `art-${Date.now().toString(36)}`,
      name: payload.name.trim(),
      workshopName: payload.workshopName.trim(),
      craftTradition: payload.craftTradition?.trim() || 'Regional Indian Handicraft',
      city: payload.city.trim(),
      state: payload.state.trim(),
      lat: typeof payload.lat === 'number' ? payload.lat : 22.9734,
      lng: typeof payload.lng === 'number' ? payload.lng : 78.6569,
      yearsExperience: Number(payload.yearsExperience) || 5,
      bio: payload.bio?.trim() || 'Independent Indian craft workshop selling directly without middlemen.',
      galleryType: payload.galleryType || 'Rural Workshop',
      visitingHours: payload.visitingHours?.trim() || 'Mon–Sat · 10:00 AM – 6:00 PM',
      specialties:
        Array.isArray(payload.specialties) && payload.specialties.length > 0
          ? payload.specialties
          : ['Gifts'],
      portraitKey: payload.portraitKey || 'artisan-potter',
      upcyclesWaste: Boolean(payload.upcyclesWaste),
      verifiedDirect: false,
    };
    db.artisans.unshift(newArtisan);
    saveDb(db);
    res.status(201).json(newArtisan);
  });

  app.post('/api/products', (req, res) => {
    const db = ensureDb();
    const payload = req.body as Partial<Product>;
    if (!payload.title || !payload.category || !payload.priceINR || !payload.artisanId) {
      res.status(400).json({ error: 'Title, category, price, and artisan are required.' });
      return;
    }
    const artisan = db.artisans.find((a) => a.id === payload.artisanId);
    const newProduct: Product = {
      id: `prod-${Date.now().toString(36)}`,
      title: payload.title.trim(),
      subtitle: payload.subtitle?.trim() || 'Handcrafted direct-from-atelier piece',
      category: payload.category,
      priceINR: Math.max(100, Number(payload.priceINR)),
      artisanId: payload.artisanId,
      stock: Math.max(0, Number(payload.stock ?? 5)),
      customizable: Boolean(payload.customizable),
      isTrashToArt: Boolean(payload.isTrashToArt),
      dimensions: payload.dimensions?.trim() || '20 cm × 15 cm',
      weightGrams: Number(payload.weightGrams) || 850,
      artworkKey: payload.artworkKey || 'blue-pottery-urn',
      imageDataUrl: payload.imageDataUrl,
      description:
        payload.description?.trim() ||
        'Crafted directly in our workshop using traditional regional techniques and natural finishes.',
      leadTimeDays: Number(payload.leadTimeDays) || 7,
      craftDna: payload.craftDna || {
        materials: ['Natural Regional Materials'],
        techniques: ['Traditional Handcrafting'],
        origin: artisan ? `${artisan.city}, ${artisan.state}` : 'India',
        laborHours: 12,
        artisanSharePercent: 88,
        sustainabilityNote: 'Small-batch handmade production with minimal ecological footprint.',
        massProducedContrast: [
          {
            craftMitra: 'Handcrafted individually with transparent artisan attribution',
            massProduced: 'Factory assembly-line replica with synthetic finishes',
          },
        ],
      },
      threeDConfig: payload.threeDConfig || {
        shape: 'vase',
        materialType: 'ceramic',
        patternMotif: 'floral',
        primaryHex: '#F4F1EA',
        secondaryHex: '#1E3A5F',
        accentHex: '#A67C2E',
        heightScale: 1,
        widthScale: 1,
        finishRoughness: 0.25,
      },
    };
    db.products.unshift(newProduct);
    saveDb(db);
    res.status(201).json(newProduct);
  });

  app.patch('/api/products/:id', (req, res) => {
    const db = ensureDb();
    const idx = db.products.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const updates = req.body as Partial<Product>;
    db.products[idx] = {
      ...db.products[idx],
      ...(updates.priceINR !== undefined ? { priceINR: Math.max(50, Number(updates.priceINR)) } : {}),
      ...(updates.stock !== undefined ? { stock: Math.max(0, Number(updates.stock)) } : {}),
      ...(updates.customizable !== undefined ? { customizable: Boolean(updates.customizable) } : {}),
    };
    saveDb(db);
    res.json(db.products[idx]);
  });

  app.post('/api/orders', (req, res) => {
    const db = ensureDb();
    const payload = req.body as Partial<Order> & { idempotencyKey?: string };
    if (!payload.buyerName || !payload.shippingAddress || !payload.items || payload.items.length === 0) {
      res.status(400).json({ error: 'Buyer name, shipping address, and at least one item are required.' });
      return;
    }

    if (payload.idempotencyKey) {
      const existing = db.orders.find(
        (o) => (o as Order & { idempotencyKey?: string }).idempotencyKey === payload.idempotencyKey,
      );
      if (existing) {
        res.status(200).json(existing);
        return;
      }
    }

    const trustedItems = [];
    for (const item of payload.items) {
      if (!item.quantity || item.quantity <= 0) {
        res.status(400).json({ error: 'Item quantity must be at least 1.' });
        return;
      }
      const prod = db.products.find((p) => p.id === item.productId);
      if (prod) {
        if (prod.stock < item.quantity) {
          res.status(400).json({ error: `Insufficient stock for ${prod.title} (available: ${prod.stock}).` });
          return;
        }
        trustedItems.push({
          ...item,
          title: prod.title,
          priceINR: prod.priceINR,
          artisanId: prod.artisanId,
        });
      } else {
        trustedItems.push(item);
      }
    }

    const subtotalINR = trustedItems.reduce((acc, item) => acc + item.priceINR * item.quantity, 0);
    const shippingINR = subtotalINR >= 2500 ? 0 : 180;
    const totalINR = subtotalINR + shippingINR;
    const isCod = payload.paymentMethod === 'Cash on Delivery';

    const deliveryDate = new Date();
    deliveryDate.setDate(deliveryDate.getDate() + (payload.isCustomOrder ? 14 : 7));

    const paymentMethod = payload.paymentMethod || 'UPI';
    const paymentReference =
      payload.paymentReference?.trim() ||
      `${isCod ? 'COD-REF' : 'SIM-TXN'}-${Date.now().toString(36).toUpperCase().slice(-6)}-${Math.floor(1000 + Math.random() * 8999)}`;

    const newOrder: Order & { idempotencyKey?: string } = {
      id: `CM-2026-${Math.floor(1000 + Math.random() * 8999)}`,
      createdAt: new Date().toISOString(),
      buyerName: payload.buyerName.trim(),
      buyerEmail: payload.buyerEmail?.trim() || 'buyer@craftmitra.in',
      buyerPhone: payload.buyerPhone?.trim() || '+91 98000 00000',
      shippingAddress: payload.shippingAddress.trim(),
      city: payload.city?.trim() || 'Jaipur',
      pincode: payload.pincode?.trim() || '302001',
      paymentMethod,
      ...(payload.paymentDetail?.trim()
        ? { paymentDetail: payload.paymentDetail.trim() }
        : {}),
      paymentReference,
      paymentStatus: isCod ? 'COD Pending' : 'Simulated Paid',
      status: isCod ? 'Placed' : 'Paid',
      items: trustedItems,
      subtotalINR,
      shippingINR,
      totalINR,
      trackingCode: `IND-CRAFT-${Math.floor(10000 + Math.random() * 89999)}`,
      artisanNote: isCod
        ? 'COD order received by workshop. Preparing materials for dispatch.'
        : 'Simulated online payment confirmed. Artisan workshop notified to begin preparation.',
      estimatedDelivery: deliveryDate.toISOString().slice(0, 10),
      isCustomOrder: Boolean(payload.isCustomOrder),
      ...(payload.idempotencyKey ? { idempotencyKey: payload.idempotencyKey } : {}),
    };

    for (const item of trustedItems) {
      const p = db.products.find((prod) => prod.id === item.productId);
      if (p) {
        p.stock = Math.max(0, p.stock - item.quantity);
      }
    }

    db.orders.unshift(newOrder);
    saveDb(db);
    res.status(201).json(newOrder);
  });

  app.patch('/api/orders/:id', (req, res) => {
    const db = ensureDb();
    const idx = db.orders.findIndex((o) => o.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const { status, artisanNote, trackingCode } = req.body as {
      status?: OrderStatus;
      artisanNote?: string;
      trackingCode?: string;
    };
    db.orders[idx] = {
      ...db.orders[idx],
      ...(status ? { status } : {}),
      ...(artisanNote ? { artisanNote } : {}),
      ...(trackingCode ? { trackingCode } : {}),
    };
    saveDb(db);
    res.json(db.orders[idx]);
  });

  app.post('/api/custom-requests', (req, res) => {
    const db = ensureDb();
    const payload = req.body as Partial<CustomOrderRequest> & {
      createOrderNow?: boolean;
      buyerPhone?: string;
      shippingAddress?: string;
      city?: string;
      pincode?: string;
      paymentMethod?: Order['paymentMethod'];
    };

    if (!payload.buyerName || !payload.title || !payload.artisanId || !payload.threeDConfig) {
      res.status(400).json({ error: 'Buyer name, title, artisan, and 3D specification are required.' });
      return;
    }

    const requestId = `REQ-2026-${Math.floor(100 + Math.random() * 899)}`;
    let linkedOrderId: string | undefined;

    if (payload.createOrderNow && payload.shippingAddress) {
      const price = Math.max(500, Number(payload.estimatedPriceINR) || 3800);
      const isCod = payload.paymentMethod === 'Cash on Delivery';
      const deliveryDate = new Date();
      deliveryDate.setDate(deliveryDate.getDate() + 14);

      const newOrder: Order = {
        id: `CM-2026-${Math.floor(1000 + Math.random() * 8999)}`,
        createdAt: new Date().toISOString(),
        buyerName: payload.buyerName.trim(),
        buyerEmail: payload.buyerEmail?.trim() || 'buyer@craftmitra.in',
        buyerPhone: payload.buyerPhone?.trim() || '+91 98000 00000',
        shippingAddress: payload.shippingAddress.trim(),
        city: payload.city?.trim() || 'Mumbai',
        pincode: payload.pincode?.trim() || '400001',
        paymentMethod: payload.paymentMethod || 'UPI',
        paymentStatus: isCod ? 'COD Pending' : 'Paid',
        status: isCod ? 'Placed' : 'Crafting',
        items: [
          {
            productId: requestId,
            title: `Custom 3D: ${payload.title.trim()}`,
            priceINR: price,
            quantity: 1,
            artisanId: payload.artisanId,
            customNote: payload.customNotes || payload.prompt,
            threeDConfig: payload.threeDConfig,
          },
        ],
        subtotalINR: price,
        shippingINR: 0,
        totalINR: price,
        trackingCode: `IND-CUST-${Math.floor(10000 + Math.random() * 89999)}`,
        artisanNote: 'Custom 3D blueprint received by artisan studio. Sourcing raw materials.',
        estimatedDelivery: deliveryDate.toISOString().slice(0, 10),
        isCustomOrder: true,
      };
      db.orders.unshift(newOrder);
      linkedOrderId = newOrder.id;
    }

    const customReq: CustomOrderRequest = {
      id: requestId,
      createdAt: new Date().toISOString(),
      buyerName: payload.buyerName.trim(),
      buyerEmail: payload.buyerEmail?.trim() || 'buyer@craftmitra.in',
      artisanId: payload.artisanId,
      title: payload.title.trim(),
      category: payload.category || 'Pottery',
      prompt: payload.prompt || '',
      customNotes: payload.customNotes || '',
      dimensionsText: payload.dimensionsText || '24 cm H × 16 cm Ø',
      estimatedPriceINR: Number(payload.estimatedPriceINR) || 3800,
      threeDConfig: payload.threeDConfig,
      status: linkedOrderId ? 'In Crafting' : 'Requested',
      linkedOrderId,
    };

    db.customRequests.unshift(customReq);
    saveDb(db);
    res.status(201).json({ customRequest: customReq, orderId: linkedOrderId });
  });

  app.patch('/api/custom-requests/:id', (req, res) => {
    const db = ensureDb();
    const idx = db.customRequests.findIndex((r) => r.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Custom request not found.' });
      return;
    }
    const { status, estimatedPriceINR } = req.body as {
      status?: CustomOrderRequest['status'];
      estimatedPriceINR?: number;
    };
    db.customRequests[idx] = {
      ...db.customRequests[idx],
      ...(status ? { status } : {}),
      ...(estimatedPriceINR !== undefined ? { estimatedPriceINR: Number(estimatedPriceINR) } : {}),
    };
    saveDb(db);
    res.json(db.customRequests[idx]);
  });

  app.post('/api/ai/search', async (req, res) => {
    try {
      const { query, imageBase64, imageMimeType } = req.body as {
        query?: string;
        imageBase64?: string;
        imageMimeType?: string;
      };

      if (!query?.trim() && !imageBase64) {
        res.status(400).json({ error: 'Please provide a search query or an inspiration image.' });
        return;
      }

      const db = ensureDb();
      const catalogSummary = db.products.map((p) => {
        const artisan = db.artisans.find((a) => a.id === p.artisanId);
        return {
          id: p.id,
          title: p.title,
          category: p.category,
          priceINR: p.priceINR,
          isTrashToArt: p.isTrashToArt,
          customizable: p.customizable,
          materials: p.craftDna.materials,
          origin: p.craftDna.origin,
          artisan: artisan?.name,
          description: p.description,
        };
      });

      const ai = getGeminiClient();
      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

      if (imageBase64 && imageMimeType) {
        parts.push({
          inlineData: {
            mimeType: imageMimeType,
            data: imageBase64,
          },
        });
      }

      parts.push({
        text: `You are CraftMitra's Indian handicraft curator. Match the buyer's search request${
          imageBase64 ? ' and uploaded visual inspiration' : ''
        } against the verified artisan catalog below.
Buyer query: "${query || 'Find handcrafted items matching the style, color palette, and materials in this image'}"

Catalog JSON:
${JSON.stringify(catalogSummary)}

Return the best matching product IDs ranked from strongest match to weakest match (at least 1 if loosely relevant, or empty array if nothing fits), a concise 1-2 sentence explanation referencing materials/style/budget, up to 4 detected visual or material motifs, and the closest category name or "All".`,
      });

      const response = await ai.models.generateContent({
        model: getConfiguredGeminiModel('GEMINI_SEARCH_MODEL'),
        contents: { parts },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              matchedProductIds: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              explanation: { type: Type.STRING },
              detectedMotifs: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              suggestedCategory: { type: Type.STRING },
            },
            required: ['matchedProductIds', 'explanation', 'detectedMotifs', 'suggestedCategory'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'AI search failed.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/ai/custom-design', async (req, res) => {
    try {
      const { prompt, category, materialPreference, imageBase64, imageMimeType } = req.body as {
        prompt: string;
        category?: string;
        materialPreference?: string;
        imageBase64?: string;
        imageMimeType?: string;
      };

      if (!prompt?.trim() && !imageBase64) {
        res.status(400).json({ error: 'Please describe your custom craft idea or upload a reference image.' });
        return;
      }

      const db = ensureDb();
      const artisanSummary = db.artisans.map((a) => ({
        id: a.id,
        name: a.name,
        craftTradition: a.craftTradition,
        city: a.city,
        specialties: a.specialties,
      }));

      const ai = getGeminiClient();
      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

      if (imageBase64 && imageMimeType) {
        parts.push({
          inlineData: {
            mimeType: imageMimeType,
            data: imageBase64,
          },
        });
      }

      parts.push({
        text: `You are CraftMitra's Master Craft Design Director. Convert the buyer's custom handicraft request${
          imageBase64 ? ' and reference image' : ''
        } into an authentic Indian artisanal design concept and 3D viewer parameters.

Buyer Prompt: "${prompt || 'Create a bespoke Indian handicraft inspired by the attached image'}"
Preferred Category: "${category || 'Any'}"
Material Preference: "${materialPreference || 'Artisan recommendation'}"

Available Artisans:
${JSON.stringify(artisanSummary)}

Rules for threeDConfig:
- shape must be one of: "vase", "textile", "tote", "organizer", "canvas", "lamp", "bowl", "sculpture", "plate", "concept" (pick "textile" for carpets/rugs/tapestries/stoles, "tote" for bags/pouches, "organizer" for desk organizers/wooden boxes/trays, "canvas" for paintings/framed wall art, "sculpture" for brass/wood idols/statues, "lamp" for lamps/lanterns, "vase" ONLY for pots/planters/vases, "concept" when no specific form matches)
- materialType must be one of: "ceramic", "brass", "wood", "recycled_glass", "terracotta"
- patternMotif must be one of: "floral", "geometric", "tribal", "wave"
- primaryHex, secondaryHex, accentHex must be valid 6-digit hex codes like "#1E3A5F"
- heightScale between 0.75 and 1.35, widthScale between 0.75 and 1.35
- finishRoughness between 0.12 (glossy glaze/polished metal) and 0.8 (raw terracotta/matte wood/woven textile)
- estimatedPriceINR realistic direct-to-artisan price in INR between 1200 and 12000`,
      });

      const response = await ai.models.generateContent({
        model: getConfiguredGeminiModel('GEMINI_DESIGN_MODEL', 'gemini-3.8-flash'),
        contents: { parts },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              craftTradition: { type: Type.STRING },
              recommendedArtisanId: { type: Type.STRING },
              estimatedPriceINR: { type: Type.NUMBER },
              leadTimeDays: { type: Type.NUMBER },
              designNarrative: { type: Type.STRING },
              artisanInstructions: { type: Type.STRING },
              threeDConfig: {
                type: Type.OBJECT,
                properties: {
                  shape: { type: Type.STRING },
                  materialType: { type: Type.STRING },
                  patternMotif: { type: Type.STRING },
                  primaryHex: { type: Type.STRING },
                  secondaryHex: { type: Type.STRING },
                  accentHex: { type: Type.STRING },
                  heightScale: { type: Type.NUMBER },
                  widthScale: { type: Type.NUMBER },
                  finishRoughness: { type: Type.NUMBER },
                },
                required: [
                  'shape',
                  'materialType',
                  'patternMotif',
                  'primaryHex',
                  'secondaryHex',
                  'accentHex',
                  'heightScale',
                  'widthScale',
                  'finishRoughness',
                ],
              },
            },
            required: [
              'title',
              'craftTradition',
              'recommendedArtisanId',
              'estimatedPriceINR',
              'leadTimeDays',
              'designNarrative',
              'artisanInstructions',
              'threeDConfig',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'AI custom design generation failed.';
      res.status(500).json({ error: message });
    }
  });

  const aiDesignDeps: AiDesignDependencies = {
    getConfiguredModel: getConfiguredGeminiModel,
    getArtisans: () => ensureDb().artisans,
    timeoutMs: Number(process.env.GEMINI_TIMEOUT_MS) || 120_000,
    generateWithModel: async ({ model, parts, responseSchema, signal }) => {
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model,
        contents: { parts },
        config: {
          responseMimeType: 'application/json',
          responseSchema,
          abortSignal: signal,
        },
      });
      return { text: response.text };
    },
  };

  app.post('/api/ai/design/interpret', createInterpretDesignHandler(aiDesignDeps));
  app.post('/api/ai/design/refine', createRefineDesignHandler(aiDesignDeps));

  const supabaseUrl = process.env.VITE_SUPABASE_URL?.trim();
  const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY?.trim();
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const hasServerSupabase =
    Boolean(supabaseUrl) &&
    Boolean(supabaseAnonKey) &&
    !supabaseUrl!.includes('YOUR_SUPABASE_URL') &&
    !supabaseUrl!.includes('your-project.supabase.co');

  const createRequestSupabaseClient = (authToken?: string) => {
    if (!hasServerSupabase || !supabaseUrl || !supabaseAnonKey) return null;
    return createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      ...(authToken
        ? { global: { headers: { Authorization: `Bearer ${authToken}` } } }
        : {}),
    });
  };

  const serverWriteSupabase =
    hasServerSupabase && supabaseUrl && supabaseServiceKey
      ? createClient(supabaseUrl, supabaseServiceKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        })
      : null;

  const aiTranslateDeps: AiTranslateDependencies = {
    getConfiguredModel: getConfiguredGeminiModel,
    timeoutMs: Number(process.env.GEMINI_TIMEOUT_MS) || 60_000,
    publicCacheFilePath: path.join(DATA_DIR, 'craftmitra-translations.json'),
    generateWithModel: aiDesignDeps.generateWithModel,
    verifyPrivateEntityAccess: hasServerSupabase
      ? async ({ entityType, entityId, authToken }) => {
          const client = createRequestSupabaseClient(authToken);
          return verifySupabasePrivateAccess({
            client,
            entityType,
            entityId,
            authToken,
          });
        }
      : undefined,
    readFromDatabase: hasServerSupabase
      ? async ({ entityType, entityId, targetLang, authToken }) => {
          if (PRIVATE_CONTENT_ENTITY_TYPES.has(entityType) && !authToken) {
            return [];
          }
          const client = createRequestSupabaseClient(authToken);
          if (!client) return [];
          const { data, error } = await client
            .from('content_translations')
            .select(
              'entity_type, entity_id, field_name, source_lang, source_hash, target_lang, translated_text, is_transliterated, status, model_name, updated_at',
            )
            .eq('entity_type', entityType)
            .eq('entity_id', entityId)
            .eq('target_lang', targetLang)
            .eq('status', 'ready');

          if (error || !data) return [];
          return data.map((row: any) => {
            let decoded: unknown = row.translated_text;
            if (row.field_name === 'craft_dna' || row.field_name === 'design_blueprint') {
              try {
                decoded = JSON.parse(row.translated_text);
              } catch {
                decoded = row.translated_text;
              }
            }
            return {
              entityType: row.entity_type,
              entityId: row.entity_id,
              fieldName: row.field_name,
              sourceLang: row.source_lang,
              sourceHash: row.source_hash,
              targetLang: row.target_lang,
              translatedValue: decoded,
              isTransliterated: Boolean(row.is_transliterated),
              status: 'ready' as const,
              modelName: row.model_name || 'supabase-cache',
              updatedAt: row.updated_at || new Date().toISOString(),
            };
          });
        }
      : undefined,
    writeToDatabase: serverWriteSupabase
      ? async (records) => {
          const persistable = records.filter((r) => !r.entityId.startsWith('ai-blueprint-'));
          if (persistable.length === 0) return;
          const rows = persistable.map((r) => ({
            entity_type: r.entityType,
            entity_id: r.entityId,
            field_name: r.fieldName,
            source_lang: r.sourceLang,
            source_hash: r.sourceHash,
            target_lang: r.targetLang,
            translated_text:
              typeof r.translatedValue === 'string'
                ? r.translatedValue
                : JSON.stringify(r.translatedValue),
            is_transliterated: r.isTransliterated,
            status: 'ready',
            model_name: r.modelName,
          }));
          await serverWriteSupabase
            .from('content_translations')
            .upsert(rows, { onConflict: 'entity_type,entity_id,field_name,target_lang' });
        }
      : undefined,
  };

  app.post('/api/ai/translate', createTranslateContentHandler(aiTranslateDeps));

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CraftMitra server running on http://localhost:${PORT}`);
  });
}

startServer();
