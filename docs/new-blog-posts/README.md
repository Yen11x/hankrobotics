# Two blog posts to add in the blog admin

Blog posts live in the database, so add these through /admin (New post). The title creates the URL, so paste it exactly.

## 1. Solar panel cleaning cost
- Title: Solar Panel Cleaning Cost: What Florida Property Owners Actually Pay
- URL it creates: /blog/solar-panel-cleaning-cost-what-florida-property-owners-actually-pay
- Category: Solar Panel Cleaning
- Description: What solar panel cleaning costs in South Florida, what changes the price, whether rain is enough, and what to check before you book.
- Content: blog-solar-panel-cleaning-cost.html

## 2. Storefront window cleaning
- Title: Storefront Window Cleaning: Why Retail Glass Needs Its Own Approach
- URL it creates: /blog/storefront-window-cleaning-why-retail-glass-needs-its-own-approach
- Category: Window Cleaning
- Description: Why storefront glass gets dirty faster than office windows, how often to clean it, what a good clean includes and what it costs in Miami.
- Content: blog-storefront-window-cleaning.html

After both are live, remove their two lines from `pathFixes` in api/lib/blogSanitize.js so old links go to the new posts instead of the stand-in pages.
