const express = require('express');
const axios = require('axios');
const cors = require('cors');
const app = express();

app.use(express.json());
app.use(cors());

const PESAPAL_CONFIG = {
    consumerKey: "qbOI6svUlF0TrXaUIPpeiFVnBxRnDdV0",
    consumerSecret: "SKLOtDCmuZnkNj1nIj884Fn3PwY=",
    apiBaseUrl: "https://pay.pesapal.com/v3" // Live URL
};

// 1. Get Access Token
async function getAccessToken() {
    const response = await axios.post(`${PESAPAL_CONFIG.apiBaseUrl}/api/Auth/RequestToken`, {
        consumer_key: PESAPAL_CONFIG.consumerKey,
        consumer_secret: PESAPAL_CONFIG.consumerSecret
    });
    return response.data.token;
}

// 2. Register IPN (Required by Pesapal)
async function registerIPN(token) {
    const response = await axios.post(`${PESAPAL_CONFIG.apiBaseUrl}/api/URLSetup/RegisterIPN`, {
        url: "https://invoicing.pesapal.com/PaymentProcessed/payment", // Needs to be a public URL (use ngrok for local testing)
        ipn_notification_type: "GET"
    }, {
        headers: { Authorization: `Bearer ${token}` }
    });
    return response.data.ipn_id;
}

// 3. Create Payment Order
app.post('/api/pay', async (req, res) => {
    try {
        const { amount, phone, email, name, description, reference } = req.body;
        const token = await getAccessToken();
        const ipnId = await registerIPN(token);

        const orderRequest = {
            id: reference,
            currency: "USD",
            amount: amount,
            description: description,
            callback_url: "",
            notification_id: ipnId,
            billing_address: {
                email_address: email,
                phone_number: phone,
                first_name: name
            }
        };

        const response = await axios.post(`${PESAPAL_CONFIG.apiBaseUrl}/api/Transactions/SubmitOrderRequest`, orderRequest, {
            headers: { Authorization: `Bearer ${token}` }
        });

        // Send the real Pesapal Redirect URL to the frontend
        res.json({ redirect_url: response.data.redirect_url });
    } catch (error) {
        console.error(error.response ? error.response.data : error.message);
        res.status(500).json({ error: "Payment initiation failed" });
    }
});

// 4. IPN Listener Endpoint (Required to receive payment confirmation from Pesapal)
app.get('/ipn', (req, res) => {
    const { OrderTrackingId, OrderMerchantReference } = req.query;
    console.log(`Payment Update: Tracking ID ${OrderTrackingId} for Order ${OrderMerchantReference}`);
    res.status(200).json({
        order_tracking_id: OrderTrackingId,
        merchant_reference: OrderMerchantReference,
        status: 200
    });
});

app.listen(3000, () => console.log('Server running on http://localhost:3000'));