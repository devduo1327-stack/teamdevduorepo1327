import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import Stripe from "stripe";
import admin from "firebase-admin";
import { getFirestore as getAdminFirestore } from "firebase-admin/firestore";
import { LEGENDARY_BUNDLES } from "./src/constants.js";
import dotenv from "dotenv";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Initialize Firebase Admin
// We use the project ID from the config file
import firebaseConfig from "./firebase-applet-config.json" assert { type: "json" };

const adminApp = !admin.apps.length 
  ? admin.initializeApp({ projectId: firebaseConfig.projectId })
  : admin.app();

// Use the specific database ID if provided
const getFirestore = () => {
  return getAdminFirestore(adminApp, firebaseConfig.firestoreDatabaseId);
};

let stripe: Stripe | null = null;
const getStripe = () => {
  if (!stripe) {
    const key = process.env.STRIPE_SECRET_KEY;
    if (!key) {
      throw new Error("STRIPE_SECRET_KEY is not set");
    }
    stripe = new Stripe(key);
  }
  return stripe;
};

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Webhook needs raw body for signature verification
  app.post("/api/webhook/stripe", express.raw({ type: "application/json" }), async (req, res) => {
    const sig = req.headers["stripe-signature"];
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

    if (!sig || !webhookSecret) {
      console.error("Missing stripe-signature or STRIPE_WEBHOOK_SECRET");
      return res.status(400).send("Webhook Error: Missing signature or secret");
    }

    let event;

    try {
      event = getStripe().webhooks.constructEvent(req.body, sig, webhookSecret);
    } catch (err: any) {
      console.error(`Webhook Error: ${err.message}`);
      return res.status(400).send(`Webhook Error: ${err.message}`);
    }

    if (event.type === "checkout.session.completed") {
      const session = event.data.object as Stripe.Checkout.Session;
      const userId = session.metadata?.userId;
      const bundleId = session.metadata?.bundleId;

      if (userId && bundleId) {
        const bundle = LEGENDARY_BUNDLES.find((b) => b.id === bundleId);
        if (bundle) {
          console.log(`Granting bundle ${bundleId} to user ${userId}`);
          const userRef = getFirestore().collection("users").doc(userId);
          
          try {
            await getFirestore().runTransaction(async (transaction) => {
              const userDoc = await transaction.get(userRef);
              if (!userDoc.exists) return;

              const data = userDoc.data() || {};
              const currentInventory = data.inventory || {};
              const currentCoins = data.totalCoins || 0;

              const updates: any = {};

              // Grant coins
              if (bundle.items.coins) {
                updates.totalCoins = currentCoins + bundle.items.coins;
              }

              // Grant skins
              if (bundle.items.skins) {
                const currentSkins = currentInventory.brushSkins || [];
                const newSkins = [...new Set([...currentSkins, ...bundle.items.skins])];
                updates["inventory.brushSkins"] = newSkins;
              }

              // Grant themes
              if (bundle.items.themes) {
                const currentThemes = currentInventory.unlockedThemes || [];
                const newThemes = [...new Set([...currentThemes, ...bundle.items.themes])];
                updates["inventory.unlockedThemes"] = newThemes;
              }

              // Grant powerups
              if (bundle.items.powerups) {
                for (const [pu, amount] of Object.entries(bundle.items.powerups)) {
                  updates[`inventory.${pu}`] = (currentInventory[pu] || 0) + (amount as number);
                }
              }

              transaction.update(userRef, updates);
            });
            console.log(`Successfully granted bundle ${bundleId} to user ${userId}`);
          } catch (error) {
            console.error("Error updating user inventory:", error);
          }
        }
      }
    }

    res.json({ received: true });
  });

  app.use(express.json());

  app.post("/api/create-checkout-session", async (req, res) => {
    const { bundleId, userId } = req.body;

    if (!bundleId || !userId) {
      return res.status(400).json({ error: "Missing bundleId or userId" });
    }

    const bundle = LEGENDARY_BUNDLES.find((b) => b.id === bundleId);
    if (!bundle) {
      return res.status(404).json({ error: "Bundle not found" });
    }

    try {
      const session = await getStripe().checkout.sessions.create({
        payment_method_types: ["card"],
        line_items: [
          {
            price_data: {
              currency: "usd",
              product_data: {
                name: bundle.name,
                description: bundle.description,
              },
              unit_amount: bundle.price,
            },
            quantity: 1,
          },
        ],
        mode: "payment",
        success_url: `${process.env.APP_URL}?payment=success`,
        cancel_url: `${process.env.APP_URL}?payment=cancel`,
        metadata: {
          userId,
          bundleId,
        },
      });

      res.json({ url: session.url });
    } catch (error: any) {
      console.error("Error creating checkout session:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
