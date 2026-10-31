// Broad, user-facing connector categories. Keep source catalog categories intact;
// this layer only groups them for Discover filtering and display.
const CATEGORY_GROUPS = {
  "AI & Automation": ["AI/ML", "Automation"],
  "Developer Tools": ["Developer Tools", "Cloud Infrastructure", "Databases", "Monitoring"],
  "Data & Analytics": ["Analytics", "Data", "Research", "Maps"],
  "Design & Creative": ["Design", "Creative", "Content", "Media", "Video"],
  "Marketing & Sales": ["Marketing", "Sales", "Social", "E-commerce"],
  "Business & Operations": ["Business", "CRM", "Operations", "Product Management", "Project Management", "HR", "Recruiting", "Legal", "Government", "Logistics"],
  "Finance & Payments": ["Finance", "Payments"],
  "Communication & Productivity": ["Communication", "Email", "Productivity", "File Storage", "Events", "Customer Support"],
  "Security": ["Security"],
  "Education": ["Education"],
  "Health & Lifestyle": ["Health & Fitness", "Food & Beverage", "Travel", "Sports", "Automotive"],
  "Real Estate": ["Real Estate"],
  "Utilities": ["Utilities"],
  "Other": ["Other"],
};

const CATEGORY_LOOKUP = Object.entries(CATEGORY_GROUPS).reduce((map, [broad, values]) => {
  values.forEach((value) => { map[value] = broad; });
  return map;
}, {});

export function getBroadConnectorCategory(category) {
  return CATEGORY_LOOKUP[category] || "Other";
}

export const BROAD_CONNECTOR_CATEGORIES = Object.keys(CATEGORY_GROUPS);
