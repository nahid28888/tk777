import crypto from "crypto";
import CryptoJS from "crypto-js";
import axios from "axios";

// === CONFIG ===
const AES_KEY = "81D81499D3E513E9"; // Your AES key
const SIGN_KEY = "503ED7EC4F57AFB6"; // Your signature key
const MCH_NO = "M0307"; // Your merchant number

// === BUSINESS PAYLOAD (customize as needed) ===
const businessPayload = {
  versionNo: 1,
  mchNo: MCH_NO,
  price: 100, // in BDT
  orderDate: "20250804150000", // format yyyyMMddHHmmss
  tradeNo: "TX1234567890XYZ019",
  payType: "01",
  channelPayType: "EWALLET_BKASH",
};

// === Encrypt payload ===
function aesEncrypt(data, key) {
  const keyUtf8 = CryptoJS.enc.Utf8.parse(key);
  const iv = CryptoJS.enc.Utf8.parse("0102030405060708");
  const encrypted = CryptoJS.AES.encrypt(JSON.stringify(data), keyUtf8, {
    iv,
    mode: CryptoJS.mode.CBC,
    padding: CryptoJS.pad.Pkcs7,
  });
  return encrypted.toString(); // Base64
}

function decryptPayload(encryptedPayload, aesKey) {
  if (!encryptedPayload) {
    console.error("❌ encryptedPayload is undefined or empty.");
    return null;
  }

  try {
    const keyUtf8 = CryptoJS.enc.Utf8.parse(aesKey);
    const iv = CryptoJS.enc.Utf8.parse("0102030405060708");

    // Parse Base64
    const encryptedHexStr = CryptoJS.enc.Base64.parse(encryptedPayload);
    const cipherParams = CryptoJS.lib.CipherParams.create({
      ciphertext: encryptedHexStr,
    });

    const decrypted = CryptoJS.AES.decrypt(cipherParams, keyUtf8, {
      iv,
      mode: CryptoJS.mode.CBC,
      padding: CryptoJS.pad.Pkcs7,
    });

    const decryptedText = decrypted.toString(CryptoJS.enc.Utf8);

    if (!decryptedText) {
      console.error(
        "❌ Decryption returned empty string. Possibly wrong key or corrupted payload."
      );
      return null;
    }

    return JSON.parse(decryptedText);
  } catch (err) {
    console.error("❌ Decryption failed:", err.message);
    return null;
  }
}

// === Sign the encrypted payload ===
function generateSign(encryptedPayload, signKey) {
  return crypto
    .createHash("md5")
    .update(encryptedPayload + signKey)
    .digest("hex")
    .toUpperCase();
}

// === Main function ===
async function makePayinTransaction() {
  try {
    const encryptedPayload = aesEncrypt(businessPayload, AES_KEY);
    const sign = generateSign(encryptedPayload, SIGN_KEY);

    const requestData = {
      mchNo: MCH_NO,
      payload: encryptedPayload,
      sign: sign,
    };

    const response = await axios.post(
      "https://phpay.ipayment.vip/dgateway/ws/trans/nocard/makeOrder",
      requestData,
      { headers: { "Content-Type": "application/json" } }
    );

    return response.data;
  } catch (error) {
    if (error.response) {
      console.error(
        "❌ Error Response:\n",
        JSON.stringify(error.response.data, null, 2)
      );
    } else {
      console.error("❌ Request Error:", error.message);
    }
  }
}

async function queryPayinTransaction(tradeNo) {
  const businessPayload = {
    versionNo: 1,
    mchNo: MCH_NO,
    tradeNo: tradeNo,
  };

  const encryptedPayload = aesEncrypt(businessPayload, AES_KEY);
  const sign = generateSign(encryptedPayload, SIGN_KEY);

  const requestData = {
    mchNo: MCH_NO,
    payload: encryptedPayload,
    sign: sign,
  };

  try {
    const response = await axios.post(
      "https://phpay.ipayment.vip/dgateway/ws/trans/nocard/orderQuery",
      requestData,
      { headers: { "Content-Type": "application/json" } }
    );

    console.log(
      "🔍 Query Transaction Response:\n",
      JSON.stringify(response.data, null, 2)
    );
  } catch (error) {
    if (error.response) {
      console.error(
        "❌ Query API Error:\n",
        JSON.stringify(error.response.data, null, 2)
      );
    } else {
      console.error("❌ Network Error:", error.message);
    }
  }
}

export function verifySign(payload, sign) {
  const md5 = crypto
    .createHash("md5")
    .update(payload + SIGN_KEY)
    .digest("hex")
    .toUpperCase();
  return md5 === sign;
}

// Call deposit and get data about deposit
(async () => {
  const payinRes = await makePayinTransaction();
  const payload = decryptPayload(payinRes.payload, AES_KEY);
  console.log({ payload });
  // setTimeout(() => {
  //     queryPayinTransaction(payload.tradeNo);
  //   }, 2000);
})();

async function makePayoutTransaction() {
  const tradeNo = "PO" + Date.now(); // dynamic trade ID

  const businessPayload = {
    versionNo: 1,
    mchNo: MCH_NO,
    price: 200, // BDT
    orderDate: "20250804153000",
    tradeNo: tradeNo,
    notifyUrl: "https://yourdomain.com/payout-notify",
    mode: "S1", // S1 = Settlement, S0 = Realtime
    accBankCode: "EWALLET_BKASH", // Bank or wallet code
    accName: "Test User", // Receiver name
    accCardNo: "01735156550", // Receiver wallet no.
    purpose: "Testing",
  };

  const encryptedPayload = aesEncrypt(businessPayload, AES_KEY);
  const sign = generateSign(encryptedPayload, SIGN_KEY);

  const requestData = {
    mchNo: MCH_NO,
    payload: encryptedPayload,
    sign: sign,
  };

  try {
    const response = await axios.post(
      "https://phpay.ipayment.vip/dgateway/ws/trans/nocard/transferApply",
      requestData,
      { headers: { "Content-Type": "application/json" } }
    );

    console.log(
      "💸 Payout Transaction Response:\n",
      JSON.stringify(response.data, null, 2)
    );

    // Optional: decrypt the payload if successful
    if (response.data.state === "Successful" && response.data.payload) {
      const decrypted = decryptPayload(response.data.payload, AES_KEY);
      console.log(
        "🔓 Decrypted Payout Payload:\n",
        JSON.stringify(decrypted, null, 2)
      );
    }
  } catch (error) {
    if (error.response) {
      console.error(
        "❌ Payout API Error:\n",
        JSON.stringify(error.response.data, null, 2)
      );
    } else {
      console.error("❌ Network Error:", error.message);
    }
  }
}

//(async ()=>{
//  makePayoutTransaction()
//})()

// === Method 5: Institution Account Balance Inquiry ===
async function inquireAccountBalance() {
  const businessPayload = {
    versionNo: 1,
    mchNo: MCH_NO,
  };

  const encryptedPayload = aesEncrypt(businessPayload, AES_KEY);
  const sign = generateSign(encryptedPayload, SIGN_KEY);

  const requestData = {
    mchNo: MCH_NO,
    payload: encryptedPayload,
    sign: sign,
  };

  try {
    const response = await axios.post(
      "https://phpay.ipayment.vip/dgateway/ws/trans/nocard/accBalQuery",
      requestData,
      { headers: { "Content-Type": "application/json" } }
    );

    console.log(
      "🏦 Account Balance Inquiry Response:\n",
      JSON.stringify(response.data, null, 2)
    );

    if (response.data.state === "Successful" && response.data.payload) {
      const decrypted = decryptPayload(response.data.payload, AES_KEY);
      console.log(
        "🔓 Decrypted Account Info:\n",
        JSON.stringify(decrypted, null, 2)
      );
    }
  } catch (error) {
    if (error.response) {
      console.error(
        "❌ Account Inquiry API Error:\n",
        JSON.stringify(error.response.data, null, 2)
      );
    } else {
      console.error("❌ Network Error:", error.message);
    }
  }
}
