export default async (request, context) => {
  const url = new URL(request.url);
  const articleParam = url.searchParams.get("article");

  // যদি ইউআরএল-এ article প্যারামিটার না থাকে, তবে সাধারণ পেজ লোড হবে
  if (!articleParam) {
    return;
  }

  // মূল HTML ফাইলটি রিড করা
  const response = await context.next();
  let html = await response.text();

  const projectId = "bartahub24"; // আপনার ফায়ারবেস প্রজেক্ট আইডি
  let title = "বার্তাহাব ২৪";
  let imageUrl = "https://i.imgur.com/Ltig2C1.png"; // ডিফল্ট লোগো
  let description = "সব খবর সবার আগে";

  try {
    const firestoreUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents:runQuery`;
    
    const queryBody = {
      structuredQuery: {
        from: [{ collectionId: "news" }],
        where: {
          fieldFilter: {
            field: { fieldPath: "slug" },
            op: "EQUAL",
            value: { stringValue: articleParam }
          }
        },
        limit: 1
      }
    };

    const firestoreResponse = await fetch(firestoreUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(queryBody)
    });

    const queryData = await firestoreResponse.json();
    let docFields = null;

    if (queryData && queryData[0] && queryData[0].document) {
      docFields = queryData[0].document.fields;
    } else {
      // যদি slug দিয়ে না পাওয়া যায়, তবে সরাসরি Document ID দিয়ে ট্রাই করা হবে
      const fallbackUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/news/${articleParam}`;
      const fallbackResponse = await fetch(fallbackUrl);
      if (fallbackResponse.ok) {
        const fallbackData = await fallbackResponse.json();
        docFields = fallbackData.fields;
      }
    }

    if (docFields) {
      title = docFields.title?.stringValue || title;
      
      // ডাবল-সেফটি চেক: ডাটাবেজে imageUrl, image, বা imageurl যে বানানেই থাকুক না কেন তা স্বয়ংক্রিয়ভাবে রিড করবে
      imageUrl = docFields.imageUrl?.stringValue || 
                 docFields.image?.stringValue || 
                 docFields.imageurl?.stringValue || 
                 imageUrl;
                 
      const rawDesc = docFields.description?.stringValue || description;
      description = rawDesc.replace(/<\/?[^>]+(>|$)/g, "").substring(0, 150) + "...";
    }
  } catch (error) {
    console.error("Firestore Fetch Error: ", error);
  }

  // ডাইনামিক মেটা ট্যাগ
  const metaTags = `
    <title>${title}</title>
    <meta property="og:title" content="${title}">
    <meta property="og:image" content="${imageUrl}">
    <meta property="og:description" content="${description}">
    <meta property="og:type" content="article">
    <meta name="twitter:card" content="summary_large_image">
  `;

  // মূল HTML ফাইলে থাকা আগের ডিফল্ট <title> ট্যাগটি মুছে ফেলা
  html = html.replace(/<title>.*?<\/title>/gi, '');

  // <head> ট্যাগের ঠিক নিচে নতুন মেটা ট্যাগগুলো বসানো
  html = html.replace(/<head>/i, `<head>${metaTags}`);

  return new Response(html, {
    headers: { "content-type": "text/html; charset=utf-8" }
  });
};
