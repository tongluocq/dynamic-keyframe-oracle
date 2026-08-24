CREATE TABLE public.ontology_proposals (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  cause_variable text NOT NULL,
  effect_variable text NOT NULL,
  cause_term text,
  effect_term text,
  relation text NOT NULL DEFAULT 'causallyAffects',
  verdict text NOT NULL DEFAULT 'novel',
  status text NOT NULL DEFAULT 'pending',
  evidence jsonb NOT NULL DEFAULT '{}'::jsonb,
  note text,
  reviewed_by uuid,
  reviewed_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  UNIQUE (cause_variable, effect_variable)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.ontology_proposals TO authenticated;
GRANT ALL ON public.ontology_proposals TO service_role;

ALTER TABLE public.ontology_proposals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "ontology_proposals authenticated read"
  ON public.ontology_proposals FOR SELECT TO authenticated USING (true);
CREATE POLICY "ontology_proposals authenticated insert"
  ON public.ontology_proposals FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "ontology_proposals authenticated update"
  ON public.ontology_proposals FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "ontology_proposals authenticated delete"
  ON public.ontology_proposals FOR DELETE TO authenticated USING (true);

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER update_ontology_proposals_updated_at
  BEFORE UPDATE ON public.ontology_proposals
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();