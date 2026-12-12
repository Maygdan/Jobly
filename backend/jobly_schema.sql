--
-- PostgreSQL database dump
--

\restrict kQCyHrecYLzzmyG0P0h7hS1JS3v2gpZ1kE4Yt6XhQjyT6nIVyelEHmwVEfLdYud

-- Dumped from database version 18.7
-- Dumped by pg_dump version 18.7

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: attempt_answers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.attempt_answers (
    attempt_id bigint NOT NULL,
    item_id bigint NOT NULL,
    user_answer text NOT NULL,
    is_correct boolean,
    feedback text
);


--
-- Name: companies; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.companies (
    id bigint NOT NULL,
    name character varying(255) NOT NULL,
    site_url text,
    description text
);


--
-- Name: companies_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.companies ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.companies_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: generated_document_versions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.generated_document_versions (
    id bigint NOT NULL,
    document_id bigint NOT NULL,
    llm_request_id bigint,
    version integer NOT NULL,
    content text NOT NULL,
    origin character varying(20) NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT chk_document_versions_origin CHECK (((origin)::text = ANY ((ARRAY['ai'::character varying, 'manual'::character varying])::text[]))),
    CONSTRAINT chk_document_versions_version CHECK ((version >= 1))
);


--
-- Name: generated_document_versions_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.generated_document_versions ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.generated_document_versions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: generated_documents; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.generated_documents (
    id bigint NOT NULL,
    user_id bigint NOT NULL,
    vacancy_id bigint,
    source_resume_id bigint,
    kind character varying(20) NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT chk_generated_documents_kind CHECK (((kind)::text = ANY ((ARRAY['resume'::character varying, 'cover_letter'::character varying])::text[])))
);


--
-- Name: generated_documents_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.generated_documents ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.generated_documents_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: item_skills; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.item_skills (
    item_id bigint NOT NULL,
    skill_id bigint NOT NULL
);


--
-- Name: knowledge_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.knowledge_items (
    id bigint NOT NULL,
    kind character varying(20) NOT NULL,
    title text NOT NULL,
    body text,
    answer text,
    difficulty character varying(20) NOT NULL,
    origin character varying(20) NOT NULL,
    status character varying(20) DEFAULT 'active'::character varying NOT NULL,
    author_id bigint NOT NULL,
    llm_request_id bigint,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT chk_knowledge_items_difficulty CHECK (((difficulty)::text = ANY ((ARRAY['junior'::character varying, 'middle'::character varying, 'senior'::character varying])::text[]))),
    CONSTRAINT chk_knowledge_items_kind CHECK (((kind)::text = ANY ((ARRAY['question'::character varying, 'task'::character varying])::text[]))),
    CONSTRAINT chk_knowledge_items_origin CHECK (((origin)::text = ANY ((ARRAY['manual'::character varying, 'ai'::character varying])::text[]))),
    CONSTRAINT chk_knowledge_items_origin_llm CHECK (((((origin)::text = 'manual'::text) AND (llm_request_id IS NULL)) OR (((origin)::text = 'ai'::text) AND (llm_request_id IS NOT NULL)))),
    CONSTRAINT chk_knowledge_items_status CHECK (((status)::text = ANY ((ARRAY['active'::character varying, 'archived'::character varying])::text[])))
);


--
-- Name: knowledge_items_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.knowledge_items ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.knowledge_items_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: llm_requests; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.llm_requests (
    id bigint NOT NULL,
    user_id bigint NOT NULL,
    purpose character varying(30) NOT NULL,
    model character varying(255) NOT NULL,
    prompt text NOT NULL,
    response text,
    status character varying(20) DEFAULT 'pending'::character varying NOT NULL,
    error text,
    idempotency_key character varying(255),
    duration_ms integer,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT chk_llm_requests_duration CHECK (((duration_ms IS NULL) OR (duration_ms >= 0))),
    CONSTRAINT chk_llm_requests_purpose CHECK (((purpose)::text = ANY ((ARRAY['resume_parse'::character varying, 'resume'::character varying, 'cover_letter'::character varying, 'knowledge_item'::character varying, 'test'::character varying, 'attempt_check'::character varying])::text[]))),
    CONSTRAINT chk_llm_requests_status CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'done'::character varying, 'failed'::character varying, 'cancelled'::character varying])::text[])))
);


--
-- Name: llm_requests_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.llm_requests ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.llm_requests_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: parsing_runs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.parsing_runs (
    id bigint NOT NULL,
    source_id bigint NOT NULL,
    started_at timestamp with time zone DEFAULT now() NOT NULL,
    finished_at timestamp with time zone,
    status character varying(20) DEFAULT 'running'::character varying NOT NULL,
    found_count integer DEFAULT 0 NOT NULL,
    new_count integer DEFAULT 0 NOT NULL,
    updated_count integer DEFAULT 0 NOT NULL,
    error text,
    CONSTRAINT chk_parsing_runs_counts CHECK (((found_count >= 0) AND (new_count >= 0) AND (updated_count >= 0))),
    CONSTRAINT chk_parsing_runs_finished_at CHECK (((finished_at IS NULL) OR (finished_at >= started_at))),
    CONSTRAINT chk_parsing_runs_status CHECK (((status)::text = ANY ((ARRAY['running'::character varying, 'success'::character varying, 'failed'::character varying])::text[])))
);


--
-- Name: parsing_runs_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.parsing_runs ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.parsing_runs_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: resume_skills; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.resume_skills (
    resume_id bigint NOT NULL,
    skill_id bigint NOT NULL,
    level character varying(50)
);


--
-- Name: skills; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.skills (
    id bigint NOT NULL,
    name character varying(150) NOT NULL,
    slug character varying(150) NOT NULL,
    category character varying(50)
);


--
-- Name: skills_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.skills ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.skills_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: sources; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sources (
    id bigint NOT NULL,
    name character varying(150) NOT NULL,
    kind character varying(30) NOT NULL,
    base_url text NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    CONSTRAINT chk_sources_kind CHECK (((kind)::text = ANY ((ARRAY['aggregator'::character varying, 'company_site'::character varying])::text[])))
);


--
-- Name: sources_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.sources ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.sources_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: test_attempt_feedback; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.test_attempt_feedback (
    id bigint NOT NULL,
    attempt_id bigint NOT NULL,
    llm_request_id bigint,
    summary text NOT NULL,
    strengths text,
    weaknesses text,
    recommendations text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: test_attempt_feedback_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.test_attempt_feedback ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.test_attempt_feedback_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: test_attempts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.test_attempts (
    id bigint NOT NULL,
    test_id bigint NOT NULL,
    user_id bigint NOT NULL,
    status character varying(20) DEFAULT 'in_progress'::character varying NOT NULL,
    grading_llm_request_id bigint,
    started_at timestamp with time zone DEFAULT now() NOT NULL,
    finished_at timestamp with time zone,
    score numeric(5,2),
    CONSTRAINT chk_test_attempts_finished CHECK (((finished_at IS NULL) OR (finished_at >= started_at))),
    CONSTRAINT chk_test_attempts_score CHECK (((score IS NULL) OR ((score >= (0)::numeric) AND (score <= (100)::numeric)))),
    CONSTRAINT chk_test_attempts_status CHECK (((status)::text = ANY ((ARRAY['in_progress'::character varying, 'checking'::character varying, 'completed'::character varying])::text[])))
);


--
-- Name: test_attempts_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.test_attempts ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.test_attempts_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: test_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.test_items (
    test_id bigint NOT NULL,
    item_id bigint NOT NULL,
    "position" integer NOT NULL,
    CONSTRAINT chk_test_items_position CHECK (("position" >= 1))
);


--
-- Name: tests; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tests (
    id bigint NOT NULL,
    title character varying(255) NOT NULL,
    author_id bigint NOT NULL,
    origin character varying(20) NOT NULL,
    status character varying(20) DEFAULT 'active'::character varying NOT NULL,
    vacancy_id bigint,
    difficulty character varying(20),
    llm_request_id bigint,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT chk_tests_difficulty CHECK (((difficulty IS NULL) OR ((difficulty)::text = ANY ((ARRAY['junior'::character varying, 'middle'::character varying, 'senior'::character varying])::text[])))),
    CONSTRAINT chk_tests_origin CHECK (((origin)::text = ANY ((ARRAY['manual'::character varying, 'ai'::character varying])::text[]))),
    CONSTRAINT chk_tests_origin_llm CHECK (((((origin)::text = 'manual'::text) AND (llm_request_id IS NULL)) OR (((origin)::text = 'ai'::text) AND (llm_request_id IS NOT NULL)))),
    CONSTRAINT chk_tests_status CHECK (((status)::text = ANY ((ARRAY['active'::character varying, 'archived'::character varying])::text[])))
);


--
-- Name: tests_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.tests ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.tests_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: user_resumes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_resumes (
    id bigint NOT NULL,
    user_id bigint NOT NULL,
    title character varying(255) NOT NULL,
    file_path text NOT NULL,
    raw_text text,
    parsed_data jsonb,
    uploaded_at timestamp with time zone DEFAULT now() NOT NULL,
    parse_llm_request_id bigint
);


--
-- Name: user_resumes_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.user_resumes ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.user_resumes_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: user_roles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_roles (
    user_id bigint NOT NULL,
    role character varying(20) NOT NULL,
    CONSTRAINT chk_user_roles_role CHECK (((role)::text = ANY ((ARRAY['user'::character varying, 'admin'::character varying])::text[])))
);


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    id bigint NOT NULL,
    email character varying(255) NOT NULL,
    password_hash text NOT NULL,
    full_name character varying(255),
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: users_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.users ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.users_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: vacancies; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.vacancies (
    id bigint NOT NULL,
    source_id bigint NOT NULL,
    company_id bigint NOT NULL,
    parsing_run_id bigint,
    external_id character varying(255) NOT NULL,
    kind character varying(20) DEFAULT 'job'::character varying NOT NULL,
    title character varying(255) NOT NULL,
    description text NOT NULL,
    requirements text,
    salary_from numeric(12,2),
    salary_to numeric(12,2),
    currency character varying(3),
    location character varying(255),
    remote boolean,
    url text NOT NULL,
    status character varying(20) DEFAULT 'active'::character varying NOT NULL,
    content_hash character varying(64),
    published_at timestamp with time zone,
    parsed_at timestamp with time zone DEFAULT now() NOT NULL,
    experience character varying(40),
    employment_form character varying(40),
    CONSTRAINT chk_vacancies_kind CHECK (((kind)::text = ANY ((ARRAY['job'::character varying, 'internship'::character varying])::text[]))),
    CONSTRAINT chk_vacancies_salary CHECK ((((salary_from IS NULL) OR (salary_from >= (0)::numeric)) AND ((salary_to IS NULL) OR (salary_to >= (0)::numeric)) AND ((salary_from IS NULL) OR (salary_to IS NULL) OR (salary_from <= salary_to)))),
    CONSTRAINT chk_vacancies_status CHECK (((status)::text = ANY ((ARRAY['active'::character varying, 'archived'::character varying])::text[])))
);


--
-- Name: vacancies_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.vacancies ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.vacancies_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: vacancy_skills; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.vacancy_skills (
    vacancy_id bigint NOT NULL,
    skill_id bigint NOT NULL,
    is_required boolean DEFAULT true NOT NULL
);


--
-- Name: companies companies_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.companies
    ADD CONSTRAINT companies_pkey PRIMARY KEY (id);


--
-- Name: generated_document_versions generated_document_versions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.generated_document_versions
    ADD CONSTRAINT generated_document_versions_pkey PRIMARY KEY (id);


--
-- Name: generated_documents generated_documents_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.generated_documents
    ADD CONSTRAINT generated_documents_pkey PRIMARY KEY (id);


--
-- Name: knowledge_items knowledge_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.knowledge_items
    ADD CONSTRAINT knowledge_items_pkey PRIMARY KEY (id);


--
-- Name: llm_requests llm_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.llm_requests
    ADD CONSTRAINT llm_requests_pkey PRIMARY KEY (id);


--
-- Name: parsing_runs parsing_runs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.parsing_runs
    ADD CONSTRAINT parsing_runs_pkey PRIMARY KEY (id);


--
-- Name: attempt_answers pk_attempt_answers; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.attempt_answers
    ADD CONSTRAINT pk_attempt_answers PRIMARY KEY (attempt_id, item_id);


--
-- Name: item_skills pk_item_skills; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.item_skills
    ADD CONSTRAINT pk_item_skills PRIMARY KEY (item_id, skill_id);


--
-- Name: resume_skills pk_resume_skills; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.resume_skills
    ADD CONSTRAINT pk_resume_skills PRIMARY KEY (resume_id, skill_id);


--
-- Name: test_items pk_test_items; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.test_items
    ADD CONSTRAINT pk_test_items PRIMARY KEY (test_id, item_id);


--
-- Name: user_roles pk_user_roles; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT pk_user_roles PRIMARY KEY (user_id, role);


--
-- Name: vacancy_skills pk_vacancy_skills; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vacancy_skills
    ADD CONSTRAINT pk_vacancy_skills PRIMARY KEY (vacancy_id, skill_id);


--
-- Name: skills skills_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.skills
    ADD CONSTRAINT skills_pkey PRIMARY KEY (id);


--
-- Name: skills skills_slug_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.skills
    ADD CONSTRAINT skills_slug_key UNIQUE (slug);


--
-- Name: sources sources_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sources
    ADD CONSTRAINT sources_pkey PRIMARY KEY (id);


--
-- Name: test_attempt_feedback test_attempt_feedback_attempt_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.test_attempt_feedback
    ADD CONSTRAINT test_attempt_feedback_attempt_id_key UNIQUE (attempt_id);


--
-- Name: test_attempt_feedback test_attempt_feedback_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.test_attempt_feedback
    ADD CONSTRAINT test_attempt_feedback_pkey PRIMARY KEY (id);


--
-- Name: test_attempts test_attempts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.test_attempts
    ADD CONSTRAINT test_attempts_pkey PRIMARY KEY (id);


--
-- Name: tests tests_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tests
    ADD CONSTRAINT tests_pkey PRIMARY KEY (id);


--
-- Name: generated_document_versions uq_document_versions_number; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.generated_document_versions
    ADD CONSTRAINT uq_document_versions_number UNIQUE (document_id, version);


--
-- Name: llm_requests uq_llm_requests_idempotency; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.llm_requests
    ADD CONSTRAINT uq_llm_requests_idempotency UNIQUE (user_id, idempotency_key);


--
-- Name: test_items uq_test_items_position; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.test_items
    ADD CONSTRAINT uq_test_items_position UNIQUE (test_id, "position");


--
-- Name: vacancies uq_vacancies_source_external; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vacancies
    ADD CONSTRAINT uq_vacancies_source_external UNIQUE (source_id, external_id);


--
-- Name: user_resumes user_resumes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_resumes
    ADD CONSTRAINT user_resumes_pkey PRIMARY KEY (id);


--
-- Name: users users_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_email_key UNIQUE (email);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: vacancies vacancies_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vacancies
    ADD CONSTRAINT vacancies_pkey PRIMARY KEY (id);


--
-- Name: idx_attempt_answers_item_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_attempt_answers_item_id ON public.attempt_answers USING btree (item_id);


--
-- Name: idx_document_versions_llm_request; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_document_versions_llm_request ON public.generated_document_versions USING btree (llm_request_id) WHERE (llm_request_id IS NOT NULL);


--
-- Name: idx_generated_documents_user_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_generated_documents_user_created ON public.generated_documents USING btree (user_id, created_at DESC);


--
-- Name: idx_generated_documents_vacancy; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_generated_documents_vacancy ON public.generated_documents USING btree (vacancy_id);


--
-- Name: idx_item_skills_skill_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_item_skills_skill_id ON public.item_skills USING btree (skill_id);


--
-- Name: idx_knowledge_items_author; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_knowledge_items_author ON public.knowledge_items USING btree (author_id);


--
-- Name: idx_knowledge_items_status_difficulty_kind; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_knowledge_items_status_difficulty_kind ON public.knowledge_items USING btree (status, difficulty, kind);


--
-- Name: idx_llm_requests_pending; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_llm_requests_pending ON public.llm_requests USING btree (created_at) WHERE ((status)::text = 'pending'::text);


--
-- Name: idx_llm_requests_user_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_llm_requests_user_created ON public.llm_requests USING btree (user_id, created_at DESC);


--
-- Name: idx_parsing_runs_source_started; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_parsing_runs_source_started ON public.parsing_runs USING btree (source_id, started_at DESC);


--
-- Name: idx_resume_skills_skill_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_resume_skills_skill_id ON public.resume_skills USING btree (skill_id);


--
-- Name: idx_test_attempts_test_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_test_attempts_test_id ON public.test_attempts USING btree (test_id);


--
-- Name: idx_test_attempts_user_started; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_test_attempts_user_started ON public.test_attempts USING btree (user_id, started_at DESC);


--
-- Name: idx_test_feedback_llm_request; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_test_feedback_llm_request ON public.test_attempt_feedback USING btree (llm_request_id) WHERE (llm_request_id IS NOT NULL);


--
-- Name: idx_test_items_item_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_test_items_item_id ON public.test_items USING btree (item_id);


--
-- Name: idx_tests_vacancy; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_tests_vacancy ON public.tests USING btree (vacancy_id) WHERE (vacancy_id IS NOT NULL);


--
-- Name: idx_user_resumes_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_resumes_user_id ON public.user_resumes USING btree (user_id);


--
-- Name: idx_vacancies_company_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vacancies_company_id ON public.vacancies USING btree (company_id);


--
-- Name: idx_vacancies_location; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vacancies_location ON public.vacancies USING btree (location);


--
-- Name: idx_vacancies_parsing_run; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vacancies_parsing_run ON public.vacancies USING btree (parsing_run_id) WHERE (parsing_run_id IS NOT NULL);


--
-- Name: idx_vacancies_published_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vacancies_published_at ON public.vacancies USING btree (published_at DESC);


--
-- Name: idx_vacancies_status_kind; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vacancies_status_kind ON public.vacancies USING btree (status, kind);


--
-- Name: idx_vacancy_skills_skill_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vacancy_skills_skill_id ON public.vacancy_skills USING btree (skill_id);


--
-- Name: attempt_answers fk_attempt_answers_attempt; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.attempt_answers
    ADD CONSTRAINT fk_attempt_answers_attempt FOREIGN KEY (attempt_id) REFERENCES public.test_attempts(id) ON DELETE CASCADE;


--
-- Name: attempt_answers fk_attempt_answers_item; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.attempt_answers
    ADD CONSTRAINT fk_attempt_answers_item FOREIGN KEY (item_id) REFERENCES public.knowledge_items(id) ON DELETE RESTRICT;


--
-- Name: generated_document_versions fk_document_versions_document; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.generated_document_versions
    ADD CONSTRAINT fk_document_versions_document FOREIGN KEY (document_id) REFERENCES public.generated_documents(id) ON DELETE CASCADE;


--
-- Name: generated_document_versions fk_document_versions_llm_request; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.generated_document_versions
    ADD CONSTRAINT fk_document_versions_llm_request FOREIGN KEY (llm_request_id) REFERENCES public.llm_requests(id) ON DELETE SET NULL;


--
-- Name: generated_documents fk_generated_documents_resume; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.generated_documents
    ADD CONSTRAINT fk_generated_documents_resume FOREIGN KEY (source_resume_id) REFERENCES public.user_resumes(id) ON DELETE SET NULL;


--
-- Name: generated_documents fk_generated_documents_user; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.generated_documents
    ADD CONSTRAINT fk_generated_documents_user FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: generated_documents fk_generated_documents_vacancy; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.generated_documents
    ADD CONSTRAINT fk_generated_documents_vacancy FOREIGN KEY (vacancy_id) REFERENCES public.vacancies(id) ON DELETE SET NULL;


--
-- Name: item_skills fk_item_skills_item; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.item_skills
    ADD CONSTRAINT fk_item_skills_item FOREIGN KEY (item_id) REFERENCES public.knowledge_items(id) ON DELETE CASCADE;


--
-- Name: item_skills fk_item_skills_skill; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.item_skills
    ADD CONSTRAINT fk_item_skills_skill FOREIGN KEY (skill_id) REFERENCES public.skills(id) ON DELETE RESTRICT;


--
-- Name: knowledge_items fk_knowledge_items_author; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.knowledge_items
    ADD CONSTRAINT fk_knowledge_items_author FOREIGN KEY (author_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: knowledge_items fk_knowledge_items_llm; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.knowledge_items
    ADD CONSTRAINT fk_knowledge_items_llm FOREIGN KEY (llm_request_id) REFERENCES public.llm_requests(id) ON DELETE RESTRICT;


--
-- Name: llm_requests fk_llm_requests_user; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.llm_requests
    ADD CONSTRAINT fk_llm_requests_user FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: parsing_runs fk_parsing_runs_source; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.parsing_runs
    ADD CONSTRAINT fk_parsing_runs_source FOREIGN KEY (source_id) REFERENCES public.sources(id) ON DELETE RESTRICT;


--
-- Name: resume_skills fk_resume_skills_resume; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.resume_skills
    ADD CONSTRAINT fk_resume_skills_resume FOREIGN KEY (resume_id) REFERENCES public.user_resumes(id) ON DELETE CASCADE;


--
-- Name: resume_skills fk_resume_skills_skill; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.resume_skills
    ADD CONSTRAINT fk_resume_skills_skill FOREIGN KEY (skill_id) REFERENCES public.skills(id) ON DELETE RESTRICT;


--
-- Name: test_attempts fk_test_attempts_llm; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.test_attempts
    ADD CONSTRAINT fk_test_attempts_llm FOREIGN KEY (grading_llm_request_id) REFERENCES public.llm_requests(id) ON DELETE SET NULL;


--
-- Name: test_attempts fk_test_attempts_test; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.test_attempts
    ADD CONSTRAINT fk_test_attempts_test FOREIGN KEY (test_id) REFERENCES public.tests(id) ON DELETE RESTRICT;


--
-- Name: test_attempts fk_test_attempts_user; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.test_attempts
    ADD CONSTRAINT fk_test_attempts_user FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: test_attempt_feedback fk_test_feedback_attempt; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.test_attempt_feedback
    ADD CONSTRAINT fk_test_feedback_attempt FOREIGN KEY (attempt_id) REFERENCES public.test_attempts(id) ON DELETE CASCADE;


--
-- Name: test_attempt_feedback fk_test_feedback_llm; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.test_attempt_feedback
    ADD CONSTRAINT fk_test_feedback_llm FOREIGN KEY (llm_request_id) REFERENCES public.llm_requests(id) ON DELETE SET NULL;


--
-- Name: test_items fk_test_items_item; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.test_items
    ADD CONSTRAINT fk_test_items_item FOREIGN KEY (item_id) REFERENCES public.knowledge_items(id) ON DELETE RESTRICT;


--
-- Name: test_items fk_test_items_test; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.test_items
    ADD CONSTRAINT fk_test_items_test FOREIGN KEY (test_id) REFERENCES public.tests(id) ON DELETE CASCADE;


--
-- Name: tests fk_tests_author; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tests
    ADD CONSTRAINT fk_tests_author FOREIGN KEY (author_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: tests fk_tests_llm; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tests
    ADD CONSTRAINT fk_tests_llm FOREIGN KEY (llm_request_id) REFERENCES public.llm_requests(id) ON DELETE RESTRICT;


--
-- Name: tests fk_tests_vacancy; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tests
    ADD CONSTRAINT fk_tests_vacancy FOREIGN KEY (vacancy_id) REFERENCES public.vacancies(id) ON DELETE SET NULL;


--
-- Name: user_resumes fk_user_resumes_parse_llm_request; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_resumes
    ADD CONSTRAINT fk_user_resumes_parse_llm_request FOREIGN KEY (parse_llm_request_id) REFERENCES public.llm_requests(id) ON DELETE SET NULL;


--
-- Name: user_resumes fk_user_resumes_user; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_resumes
    ADD CONSTRAINT fk_user_resumes_user FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: user_roles fk_user_roles_user; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT fk_user_roles_user FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: vacancies fk_vacancies_company; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vacancies
    ADD CONSTRAINT fk_vacancies_company FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: vacancies fk_vacancies_parsing_run; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vacancies
    ADD CONSTRAINT fk_vacancies_parsing_run FOREIGN KEY (parsing_run_id) REFERENCES public.parsing_runs(id) ON DELETE SET NULL;


--
-- Name: vacancies fk_vacancies_source; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vacancies
    ADD CONSTRAINT fk_vacancies_source FOREIGN KEY (source_id) REFERENCES public.sources(id) ON DELETE RESTRICT;


--
-- Name: vacancy_skills fk_vacancy_skills_skill; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vacancy_skills
    ADD CONSTRAINT fk_vacancy_skills_skill FOREIGN KEY (skill_id) REFERENCES public.skills(id) ON DELETE RESTRICT;


--
-- Name: vacancy_skills fk_vacancy_skills_vacancy; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vacancy_skills
    ADD CONSTRAINT fk_vacancy_skills_vacancy FOREIGN KEY (vacancy_id) REFERENCES public.vacancies(id) ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

\unrestrict kQCyHrecYLzzmyG0P0h7hS1JS3v2gpZ1kE4Yt6XhQjyT6nIVyelEHmwVEfLdYud

