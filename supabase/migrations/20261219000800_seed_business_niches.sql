-- =============================================================================
-- Migration 08: Seed reference business_niches templates (EXACTLY 4 niches)
-- Authoritative source: src/types/niche.ts
-- Note: Contains reference templates ONLY — NO fake customers, leads,
--       invoices, or team members.
-- Health privacy: gym-fitness.health_conditions is flagged is_sensitive = true.
-- =============================================================================

INSERT INTO public.business_niches (
  id,
  title,
  description,
  pipeline_label,
  default_pipeline_stages,
  default_custom_fields,
  sort_order,
  is_active
) VALUES
(
  'real-estate',
  'Real Estate',
  'Manage property enquiries and site visits.',
  'Real Estate pipeline',
  '[
    { "key": "inquiry", "label": "Inquiry", "position": 1, "is_won_stage": false },
    { "key": "site-visit-scheduled", "label": "Site Visit Scheduled", "position": 2, "is_won_stage": false },
    { "key": "site-visit-done", "label": "Site Visit Done", "position": 3, "is_won_stage": false },
    { "key": "offer", "label": "Offer", "position": 4, "is_won_stage": false },
    { "key": "negotiation", "label": "Negotiation", "position": 5, "is_won_stage": false },
    { "key": "closed", "label": "Closed", "position": 6, "is_won_stage": true }
  ]'::jsonb,
  '[
    { "key": "property_type", "label": "Property Type", "type": "select", "required": false, "is_sensitive": false, "position": 1, "options": ["1BHK Apartment", "2BHK Apartment", "3BHK Apartment", "Villa", "Plot", "Commercial"] },
    { "key": "budget_range", "label": "Budget Range", "type": "text", "required": false, "is_sensitive": false, "position": 2, "options": [] },
    { "key": "preferred_location", "label": "Preferred Location", "type": "text", "required": false, "is_sensitive": false, "position": 3, "options": [] },
    { "key": "possession_timeline", "label": "Possession Timeline", "type": "text", "required": false, "is_sensitive": false, "position": 4, "options": [] }
  ]'::jsonb,
  1,
  true
),
(
  'marketing-agency',
  'Marketing Agency',
  'Manage prospects, proposals and clients.',
  'Marketing pipeline',
  '[
    { "key": "inquiry", "label": "Inquiry", "position": 1, "is_won_stage": false },
    { "key": "discovery-call", "label": "Discovery Call", "position": 2, "is_won_stage": false },
    { "key": "proposal-sent", "label": "Proposal Sent", "position": 3, "is_won_stage": false },
    { "key": "negotiation", "label": "Negotiation", "position": 4, "is_won_stage": false },
    { "key": "contract-signed", "label": "Contract Signed", "position": 5, "is_won_stage": true },
    { "key": "active-client", "label": "Active Client", "position": 6, "is_won_stage": true }
  ]'::jsonb,
  '[
    { "key": "service_interest", "label": "Service Interest", "type": "select", "required": false, "is_sensitive": false, "position": 1, "options": ["SEO", "Paid Ads", "Social Media", "Branding", "Full Retainer"] },
    { "key": "monthly_budget", "label": "Monthly Budget", "type": "currency", "required": false, "is_sensitive": false, "position": 2, "options": [] },
    { "key": "current_agency", "label": "Current Agency", "type": "text", "required": false, "is_sensitive": false, "position": 3, "options": [] },
    { "key": "campaign_type", "label": "Campaign Type", "type": "text", "required": false, "is_sensitive": false, "position": 4, "options": [] }
  ]'::jsonb,
  2,
  true
),
(
  'gym-fitness',
  'Gym & Fitness',
  'Track enquiries, trials and memberships.',
  'Fitness pipeline',
  '[
    { "key": "enquiry", "label": "Enquiry", "position": 1, "is_won_stage": false },
    { "key": "trial-booked", "label": "Trial Booked", "position": 2, "is_won_stage": false },
    { "key": "trial-done", "label": "Trial Done", "position": 3, "is_won_stage": false },
    { "key": "plan-offered", "label": "Plan Offered", "position": 4, "is_won_stage": false },
    { "key": "joined", "label": "Joined", "position": 5, "is_won_stage": true },
    { "key": "renewal-due", "label": "Renewal Due", "position": 6, "is_won_stage": false }
  ]'::jsonb,
  '[
    { "key": "fitness_goal", "label": "Fitness Goal", "type": "select", "required": false, "is_sensitive": false, "position": 1, "options": ["Weight Loss", "Muscle Gain", "General Fitness", "Strength", "Mobility"] },
    { "key": "preferred_plan", "label": "Preferred Plan", "type": "select", "required": false, "is_sensitive": false, "position": 2, "options": ["Monthly", "Quarterly", "Half-Yearly", "Annual", "Personal Training"] },
    { "key": "health_conditions", "label": "Health Conditions", "type": "textarea", "required": false, "is_sensitive": true, "position": 3, "options": [] },
    { "key": "preferred_timings", "label": "Preferred Timings", "type": "select", "required": false, "is_sensitive": false, "position": 4, "options": ["Early Morning", "Morning", "Afternoon", "Evening", "Night"] }
  ]'::jsonb,
  3,
  true
),
(
  'travel-tours',
  'Travel & Tours',
  'Manage trip enquiries and bookings.',
  'Travel pipeline',
  '[
    { "key": "inquiry", "label": "Inquiry", "position": 1, "is_won_stage": false },
    { "key": "itinerary-sent", "label": "Itinerary Sent", "position": 2, "is_won_stage": false },
    { "key": "revision", "label": "Revision", "position": 3, "is_won_stage": false },
    { "key": "confirmed", "label": "Confirmed", "position": 4, "is_won_stage": true },
    { "key": "payment-received", "label": "Payment Received", "position": 5, "is_won_stage": true },
    { "key": "trip-completed", "label": "Trip Completed", "position": 6, "is_won_stage": true }
  ]'::jsonb,
  '[
    { "key": "destination", "label": "Destination", "type": "text", "required": false, "is_sensitive": false, "position": 1, "options": [] },
    { "key": "travel_dates", "label": "Travel Dates", "type": "text", "required": false, "is_sensitive": false, "position": 2, "options": [] },
    { "key": "group_size", "label": "Group Size", "type": "number", "required": false, "is_sensitive": false, "position": 3, "options": [] },
    { "key": "budget_per_person", "label": "Budget Per Person", "type": "currency", "required": false, "is_sensitive": false, "position": 4, "options": [] }
  ]'::jsonb,
  4,
  true
)
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  description = EXCLUDED.description,
  pipeline_label = EXCLUDED.pipeline_label,
  default_pipeline_stages = EXCLUDED.default_pipeline_stages,
  default_custom_fields = EXCLUDED.default_custom_fields,
  sort_order = EXCLUDED.sort_order,
  is_active = EXCLUDED.is_active;

