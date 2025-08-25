require('dotenv').config();
const express = require('express');
const cors = require('cors');
const nodemailer = require('nodemailer');
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY_LIVE);

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors({
  origin: [
    'http://localhost:8000',
    'https://opium.mindofmansa.com',
    process.env.FRONTEND_URL
  ].filter(Boolean)
}));
app.use(express.json());

// Health check endpoint
app.get('/', (req, res) => {
  res.json({ message: 'Opium 89 Backend API', status: 'running' });
});

// Create checkout session endpoint
app.post('/create-checkout-session', async (req, res) => {
  try {
    const { items, successUrl, cancelUrl } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Items array is required' });
    }

    // Create line items for Stripe
    const line_items = items.map(item => ({
      price_data: {
        currency: 'usd',
        product_data: {
          name: item.name,
          description: item.description || '',
          images: item.image ? [item.image] : []
        },
        unit_amount: Math.round(item.price * 100) // Convert to cents
      },
      quantity: item.quantity || 1
    }));

    // Create Stripe checkout session
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      line_items,
      mode: 'payment',
      success_url: successUrl || `${process.env.FRONTEND_URL}/success.html`,
      cancel_url: cancelUrl || `${process.env.FRONTEND_URL}/cancel.html`,
      metadata: {
        source: 'opium89-platform'
      }
    });

    res.json({ 
      sessionId: session.id,
      url: session.url 
    });

  } catch (error) {
    console.error('Stripe checkout error:', error);
    res.status(500).json({ 
      error: 'Failed to create checkout session',
      details: error.message 
    });
  }
});

// Single item checkout endpoint
app.post('/checkout', async (req, res) => {
  try {
    const { item, successUrl, cancelUrl } = req.body;

    if (!item) {
      return res.status(400).json({ error: 'Item is required' });
    }

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      line_items: [{
        price_data: {
          currency: 'usd',
          product_data: {
            name: item.name,
            description: item.description || '',
            images: item.image ? [item.image] : []
          },
          unit_amount: Math.round(item.price * 100)
        },
        quantity: 1
      }],
      mode: 'payment',
      success_url: successUrl || `${process.env.FRONTEND_URL}/success.html`,
      cancel_url: cancelUrl || `${process.env.FRONTEND_URL}/cancel.html`,
      metadata: {
        source: 'opium89-platform',
        itemId: item.id?.toString() || 'unknown'
      }
    });

    res.json({ 
      sessionId: session.id,
      url: session.url 
    });

  } catch (error) {
    console.error('Stripe checkout error:', error);
    res.status(500).json({ 
      error: 'Failed to create checkout session',
      details: error.message 
    });
  }
});

// Email configuration
const transporter = nodemailer.createTransport({
  service: 'gmail', // or your email service
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  }
});

// Send download email endpoint
app.post('/send-download-email', async (req, res) => {
  try {
    const { email, customerName, sessionId } = req.body;
    
    if (!email) {
      return res.status(400).json({ error: 'Email is required' });
    }
    
    const downloadUrl = `${process.env.FRONTEND_URL}/download.html?session=${sessionId}`;
    
    const mailOptions = {
      from: process.env.EMAIL_USER,
      to: email,
      subject: '🎵 Your Opium 89 Download is Ready!',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #333;">Thank you for your purchase!</h2>
          <p>Hi ${customerName || 'Music Lover'},</p>
          <p>Your download for <strong>Opium 89 by Mansa Obi</strong> is now ready!</p>
          
          <div style="background: #f8f9fa; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <h3 style="margin: 0 0 10px 0;">What's Included:</h3>
            <ul>
              <li>9 High-Quality MP3 Files</li>
              <li>Complete Album Artwork</li>
              <li>Full Website Source Code</li>
              <li>Setup Guide</li>
              <li>Custom Generator Tool</li>
            </ul>
          </div>
          
          <div style="text-align: center; margin: 30px 0;">
            <a href="${downloadUrl}" 
               style="background: #00ffff; color: #000; padding: 15px 30px; 
                      text-decoration: none; border-radius: 25px; font-weight: bold;">
              🔽 Access Your Downloads
            </a>
          </div>
          
          <p><small>This link will remain active for 30 days. If you need help, contact support@creativedistro.com</small></p>
          
          <hr style="margin: 30px 0;">
          <p style="color: #666; text-align: center;">
            Powered by <strong>CreativeDistro</strong><br>
            The future of independent music distribution
          </p>
        </div>
      `
    };
    
    await transporter.sendMail(mailOptions);
    
    res.json({ 
      success: true, 
      message: 'Download email sent successfully' 
    });
    
  } catch (error) {
    console.error('Email send error:', error);
    res.status(500).json({ 
      error: 'Failed to send email',
      details: error.message 
    });
  }
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
});