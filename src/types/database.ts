export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      asistencias: {
        Row: {
          estado: Database["public"]["Enums"]["estado_asistencia"]
          fecha: string
          id: number
          inscripcion_id: string
          motivo: string | null
          sesion_id: number
        }
        Insert: {
          estado?: Database["public"]["Enums"]["estado_asistencia"]
          fecha?: string
          id?: never
          inscripcion_id: string
          motivo?: string | null
          sesion_id: number
        }
        Update: {
          estado?: Database["public"]["Enums"]["estado_asistencia"]
          fecha?: string
          id?: never
          inscripcion_id?: string
          motivo?: string | null
          sesion_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "asistencias_inscripcion_id_fkey"
            columns: ["inscripcion_id"]
            isOneToOne: false
            referencedRelation: "inscripciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asistencias_sesion_id_fkey"
            columns: ["sesion_id"]
            isOneToOne: false
            referencedRelation: "sesiones"
            referencedColumns: ["id"]
          },
        ]
      }
      banco_preguntas: {
        Row: {
          actualizado_en: string
          autor_id: string
          categoria: string
          correcta: number
          creado_en: string
          enunciado: string
          id: number
          opciones: Json
          puntaje: number
        }
        Insert: {
          actualizado_en?: string
          autor_id?: string
          categoria: string
          correcta: number
          creado_en?: string
          enunciado: string
          id?: never
          opciones: Json
          puntaje?: number
        }
        Update: {
          actualizado_en?: string
          autor_id?: string
          categoria?: string
          correcta?: number
          creado_en?: string
          enunciado?: string
          id?: never
          opciones?: Json
          puntaje?: number
        }
        Relationships: [
          {
            foreignKeyName: "banco_preguntas_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
        ]
      }
      categorias: {
        Row: {
          activa: boolean
          descripcion: string | null
          id: number
          imagen_url: string | null
          nombre: string
          padre_id: number | null
          slug: string
        }
        Insert: {
          activa?: boolean
          descripcion?: string | null
          id?: never
          imagen_url?: string | null
          nombre: string
          padre_id?: number | null
          slug: string
        }
        Update: {
          activa?: boolean
          descripcion?: string | null
          id?: never
          imagen_url?: string | null
          nombre?: string
          padre_id?: number | null
          slug?: string
        }
        Relationships: [
          {
            foreignKeyName: "categorias_padre_id_fkey"
            columns: ["padre_id"]
            isOneToOne: false
            referencedRelation: "categorias"
            referencedColumns: ["id"]
          },
        ]
      }
      certificados: {
        Row: {
          archivo_pdf: string | null
          asistencia: number | null
          codigo_unico: string
          curso_titulo: string | null
          duracion_horas: number | null
          estudiante_nombre: string | null
          fecha_emision: string
          id: string
          inscripcion_id: string
          instructor_nombre: string | null
          motivo_excepcion: string | null
          nota_final: number | null
        }
        Insert: {
          archivo_pdf?: string | null
          asistencia?: number | null
          codigo_unico: string
          curso_titulo?: string | null
          duracion_horas?: number | null
          estudiante_nombre?: string | null
          fecha_emision?: string
          id?: string
          inscripcion_id: string
          instructor_nombre?: string | null
          motivo_excepcion?: string | null
          nota_final?: number | null
        }
        Update: {
          archivo_pdf?: string | null
          asistencia?: number | null
          codigo_unico?: string
          curso_titulo?: string | null
          duracion_horas?: number | null
          estudiante_nombre?: string | null
          fecha_emision?: string
          id?: string
          inscripcion_id?: string
          instructor_nombre?: string | null
          motivo_excepcion?: string | null
          nota_final?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "certificados_inscripcion_id_fkey"
            columns: ["inscripcion_id"]
            isOneToOne: true
            referencedRelation: "inscripciones"
            referencedColumns: ["id"]
          },
        ]
      }
      comprobantes: {
        Row: {
          cliente_documento: string | null
          cliente_nombre: string | null
          concepto: string | null
          descuento: number | null
          enviado_sunat: boolean
          fecha_emision: string
          id: number
          medio: string | null
          metodo: Database["public"]["Enums"]["metodo_pago"] | null
          numero: string
          pago_id: string
          pdf_url: string | null
          razon_social: string | null
          referencia_pasarela: string | null
          ruc: string | null
          serie: string
          subtotal: number | null
          tipo: Database["public"]["Enums"]["tipo_comprobante"]
          total: number | null
        }
        Insert: {
          cliente_documento?: string | null
          cliente_nombre?: string | null
          concepto?: string | null
          descuento?: number | null
          enviado_sunat?: boolean
          fecha_emision?: string
          id?: never
          medio?: string | null
          metodo?: Database["public"]["Enums"]["metodo_pago"] | null
          numero: string
          pago_id: string
          pdf_url?: string | null
          razon_social?: string | null
          referencia_pasarela?: string | null
          ruc?: string | null
          serie: string
          subtotal?: number | null
          tipo?: Database["public"]["Enums"]["tipo_comprobante"]
          total?: number | null
        }
        Update: {
          cliente_documento?: string | null
          cliente_nombre?: string | null
          concepto?: string | null
          descuento?: number | null
          enviado_sunat?: boolean
          fecha_emision?: string
          id?: never
          medio?: string | null
          metodo?: Database["public"]["Enums"]["metodo_pago"] | null
          numero?: string
          pago_id?: string
          pdf_url?: string | null
          razon_social?: string | null
          referencia_pasarela?: string | null
          ruc?: string | null
          serie?: string
          subtotal?: number | null
          tipo?: Database["public"]["Enums"]["tipo_comprobante"]
          total?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "comprobantes_pago_id_fkey"
            columns: ["pago_id"]
            isOneToOne: true
            referencedRelation: "pagos"
            referencedColumns: ["id"]
          },
        ]
      }
      contenidos: {
        Row: {
          id: number
          modulo_id: number
          orden: number
          tipo: Database["public"]["Enums"]["tipo_contenido"]
          titulo: string
          url_archivo: string
          visible_en_temario: boolean
        }
        Insert: {
          id?: never
          modulo_id: number
          orden?: number
          tipo: Database["public"]["Enums"]["tipo_contenido"]
          titulo: string
          url_archivo: string
          visible_en_temario?: boolean
        }
        Update: {
          id?: never
          modulo_id?: number
          orden?: number
          tipo?: Database["public"]["Enums"]["tipo_contenido"]
          titulo?: string
          url_archivo?: string
          visible_en_temario?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "contenidos_modulo_id_fkey"
            columns: ["modulo_id"]
            isOneToOne: false
            referencedRelation: "modulos"
            referencedColumns: ["id"]
          },
        ]
      }
      contenidos_completados: {
        Row: {
          completado_en: string
          contenido_id: number
          inscripcion_id: string
        }
        Insert: {
          completado_en?: string
          contenido_id: number
          inscripcion_id: string
        }
        Update: {
          completado_en?: string
          contenido_id?: number
          inscripcion_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "contenidos_completados_contenido_id_fkey"
            columns: ["contenido_id"]
            isOneToOne: false
            referencedRelation: "contenidos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contenidos_completados_inscripcion_id_fkey"
            columns: ["inscripcion_id"]
            isOneToOne: false
            referencedRelation: "inscripciones"
            referencedColumns: ["id"]
          },
        ]
      }
      conversaciones: {
        Row: {
          creada_en: string
          curso_id: string
          estudiante_id: string
          id: number
          ultimo_mensaje_en: string
        }
        Insert: {
          creada_en?: string
          curso_id: string
          estudiante_id: string
          id?: never
          ultimo_mensaje_en?: string
        }
        Update: {
          creada_en?: string
          curso_id?: string
          estudiante_id?: string
          id?: never
          ultimo_mensaje_en?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversaciones_curso_id_fkey"
            columns: ["curso_id"]
            isOneToOne: false
            referencedRelation: "cursos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversaciones_estudiante_id_fkey"
            columns: ["estudiante_id"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
        ]
      }
      cupon_cursos: {
        Row: {
          cupon_id: number
          curso_id: string
        }
        Insert: {
          cupon_id: number
          curso_id: string
        }
        Update: {
          cupon_id?: number
          curso_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cupon_cursos_cupon_id_fkey"
            columns: ["cupon_id"]
            isOneToOne: false
            referencedRelation: "cupones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cupon_cursos_curso_id_fkey"
            columns: ["curso_id"]
            isOneToOne: false
            referencedRelation: "cursos"
            referencedColumns: ["id"]
          },
        ]
      }
      cupones: {
        Row: {
          activo: boolean
          codigo: string
          fecha_vigencia: string
          id: number
          porcentaje_descuento: number
          usos_maximos: number | null
        }
        Insert: {
          activo?: boolean
          codigo: string
          fecha_vigencia: string
          id?: never
          porcentaje_descuento: number
          usos_maximos?: number | null
        }
        Update: {
          activo?: boolean
          codigo?: string
          fecha_vigencia?: string
          id?: never
          porcentaje_descuento?: number
          usos_maximos?: number | null
        }
        Relationships: []
      }
      cursos: {
        Row: {
          actualizado_en: string
          categoria_id: number | null
          creado_en: string
          cupo_maximo: number
          descripcion: string | null
          destacado: boolean
          duracion_horas: number
          estado: Database["public"]["Enums"]["estado_curso"]
          id: string
          imagen_url: string | null
          instructor_id: string | null
          modalidad: Database["public"]["Enums"]["modalidad_curso"]
          nivel: Database["public"]["Enums"]["nivel_curso"]
          precio: number
          prerrequisito_curso_id: string | null
          publicar_en: string | null
          requisitos_previos: string | null
          slug: string
          titulo: string
        }
        Insert: {
          actualizado_en?: string
          categoria_id?: number | null
          creado_en?: string
          cupo_maximo?: number
          descripcion?: string | null
          destacado?: boolean
          duracion_horas?: number
          estado?: Database["public"]["Enums"]["estado_curso"]
          id?: string
          imagen_url?: string | null
          instructor_id?: string | null
          modalidad?: Database["public"]["Enums"]["modalidad_curso"]
          nivel?: Database["public"]["Enums"]["nivel_curso"]
          precio?: number
          prerrequisito_curso_id?: string | null
          publicar_en?: string | null
          requisitos_previos?: string | null
          slug: string
          titulo: string
        }
        Update: {
          actualizado_en?: string
          categoria_id?: number | null
          creado_en?: string
          cupo_maximo?: number
          descripcion?: string | null
          destacado?: boolean
          duracion_horas?: number
          estado?: Database["public"]["Enums"]["estado_curso"]
          id?: string
          imagen_url?: string | null
          instructor_id?: string | null
          modalidad?: Database["public"]["Enums"]["modalidad_curso"]
          nivel?: Database["public"]["Enums"]["nivel_curso"]
          precio?: number
          prerrequisito_curso_id?: string | null
          publicar_en?: string | null
          requisitos_previos?: string | null
          slug?: string
          titulo?: string
        }
        Relationships: [
          {
            foreignKeyName: "cursos_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "categorias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cursos_instructor_id_fkey"
            columns: ["instructor_id"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cursos_prerrequisito_curso_id_fkey"
            columns: ["prerrequisito_curso_id"]
            isOneToOne: false
            referencedRelation: "cursos"
            referencedColumns: ["id"]
          },
        ]
      }
      evaluaciones_en_curso: {
        Row: {
          evaluacion_id: number
          iniciado_en: string
          inscripcion_id: string
          numero_intento: number
          vence_en: string | null
        }
        Insert: {
          evaluacion_id: number
          iniciado_en?: string
          inscripcion_id: string
          numero_intento: number
          vence_en?: string | null
        }
        Update: {
          evaluacion_id?: number
          iniciado_en?: string
          inscripcion_id?: string
          numero_intento?: number
          vence_en?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "evaluaciones_en_curso_evaluacion_id_fkey"
            columns: ["evaluacion_id"]
            isOneToOne: false
            referencedRelation: "evaluaciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "evaluaciones_en_curso_inscripcion_id_fkey"
            columns: ["inscripcion_id"]
            isOneToOne: false
            referencedRelation: "inscripciones"
            referencedColumns: ["id"]
          },
        ]
      }
      encuesta_envios: {
        Row: {
          curso_id: string
          encuesta_id: number
          enviada_en: string
          estudiante_id: string
          id: number
          inscripcion_id: string
          respondida_en: string | null
        }
        Insert: {
          curso_id: string
          encuesta_id: number
          enviada_en?: string
          estudiante_id: string
          id?: never
          inscripcion_id: string
          respondida_en?: string | null
        }
        Update: {
          curso_id?: string
          encuesta_id?: number
          enviada_en?: string
          estudiante_id?: string
          id?: never
          inscripcion_id?: string
          respondida_en?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "encuesta_envios_curso_id_fkey"
            columns: ["curso_id"]
            isOneToOne: false
            referencedRelation: "cursos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encuesta_envios_encuesta_id_fkey"
            columns: ["encuesta_id"]
            isOneToOne: false
            referencedRelation: "encuestas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encuesta_envios_estudiante_id_fkey"
            columns: ["estudiante_id"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encuesta_envios_inscripcion_id_fkey"
            columns: ["inscripcion_id"]
            isOneToOne: false
            referencedRelation: "inscripciones"
            referencedColumns: ["id"]
          },
        ]
      }
      encuesta_preguntas: {
        Row: {
          aspecto: Database["public"]["Enums"]["aspecto_encuesta"] | null
          encuesta_id: number
          enunciado: string
          id: number
          obligatoria: boolean
          orden: number
          tipo: "ESCALA" | "TEXTO"
        }
        Insert: {
          aspecto?: Database["public"]["Enums"]["aspecto_encuesta"] | null
          encuesta_id: number
          enunciado: string
          id?: never
          obligatoria?: boolean
          orden: number
          tipo: "ESCALA" | "TEXTO"
        }
        Update: {
          aspecto?: Database["public"]["Enums"]["aspecto_encuesta"] | null
          encuesta_id?: number
          enunciado?: string
          id?: never
          obligatoria?: boolean
          orden?: number
          tipo?: "ESCALA" | "TEXTO"
        }
        Relationships: [
          {
            foreignKeyName: "encuesta_preguntas_encuesta_id_fkey"
            columns: ["encuesta_id"]
            isOneToOne: false
            referencedRelation: "encuestas"
            referencedColumns: ["id"]
          },
        ]
      }
      encuesta_respuestas: {
        Row: {
          envio_id: number
          pregunta_id: number
          texto: string | null
          valor: number | null
        }
        Insert: {
          envio_id: number
          pregunta_id: number
          texto?: string | null
          valor?: number | null
        }
        Update: {
          envio_id?: number
          pregunta_id?: number
          texto?: string | null
          valor?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "encuesta_respuestas_envio_id_fkey"
            columns: ["envio_id"]
            isOneToOne: false
            referencedRelation: "encuesta_envios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encuesta_respuestas_pregunta_id_fkey"
            columns: ["pregunta_id"]
            isOneToOne: false
            referencedRelation: "encuesta_preguntas"
            referencedColumns: ["id"]
          },
        ]
      }
      encuestas: {
        Row: {
          activa: boolean
          creada_en: string
          creada_por: string | null
          descripcion: string | null
          id: number
          titulo: string
        }
        Insert: {
          activa?: boolean
          creada_en?: string
          creada_por?: string | null
          descripcion?: string | null
          id?: never
          titulo: string
        }
        Update: {
          activa?: boolean
          creada_en?: string
          creada_por?: string | null
          descripcion?: string | null
          id?: never
          titulo?: string
        }
        Relationships: [
          {
            foreignKeyName: "encuestas_creada_por_fkey"
            columns: ["creada_por"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
        ]
      }
      evaluaciones: {
        Row: {
          curso_id: string
          fecha_limite: string | null
          id: number
          intentos_permitidos: number
          puntaje_total: number
          tiempo_limite_min: number | null
          titulo: string
        }
        Insert: {
          curso_id: string
          fecha_limite?: string | null
          id?: never
          intentos_permitidos?: number
          puntaje_total?: number
          tiempo_limite_min?: number | null
          titulo: string
        }
        Update: {
          curso_id?: string
          fecha_limite?: string | null
          id?: never
          intentos_permitidos?: number
          puntaje_total?: number
          tiempo_limite_min?: number | null
          titulo?: string
        }
        Relationships: [
          {
            foreignKeyName: "evaluaciones_curso_id_fkey"
            columns: ["curso_id"]
            isOneToOne: false
            referencedRelation: "cursos"
            referencedColumns: ["id"]
          },
        ]
      }
      foro_respuestas: {
        Row: {
          autor_id: string
          creado_en: string
          id: number
          tema_id: number
          texto: string
        }
        Insert: {
          autor_id: string
          creado_en?: string
          id?: never
          tema_id: number
          texto: string
        }
        Update: {
          autor_id?: string
          creado_en?: string
          id?: never
          tema_id?: number
          texto?: string
        }
        Relationships: [
          {
            foreignKeyName: "foro_respuestas_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "foro_respuestas_tema_id_fkey"
            columns: ["tema_id"]
            isOneToOne: false
            referencedRelation: "foro_temas"
            referencedColumns: ["id"]
          },
        ]
      }
      foro_temas: {
        Row: {
          actualizado_en: string
          autor_id: string
          contenido_id: number | null
          creado_en: string
          cuerpo: string
          curso_id: string
          id: number
          resuelto: boolean
          titulo: string
        }
        Insert: {
          actualizado_en?: string
          autor_id: string
          contenido_id?: number | null
          creado_en?: string
          cuerpo: string
          curso_id: string
          id?: never
          resuelto?: boolean
          titulo: string
        }
        Update: {
          actualizado_en?: string
          autor_id?: string
          contenido_id?: number | null
          creado_en?: string
          cuerpo?: string
          curso_id?: string
          id?: never
          resuelto?: boolean
          titulo?: string
        }
        Relationships: [
          {
            foreignKeyName: "foro_temas_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "foro_temas_contenido_id_fkey"
            columns: ["contenido_id"]
            isOneToOne: false
            referencedRelation: "contenidos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "foro_temas_curso_id_fkey"
            columns: ["curso_id"]
            isOneToOne: false
            referencedRelation: "cursos"
            referencedColumns: ["id"]
          },
        ]
      }
      inscripciones: {
        Row: {
          codigo: string
          curso_id: string
          estado: Database["public"]["Enums"]["estado_inscripcion"]
          estudiante_id: string
          fecha_inscripcion: string
          id: string
          vence_en: string | null
        }
        Insert: {
          codigo?: string
          curso_id: string
          estado?: Database["public"]["Enums"]["estado_inscripcion"]
          estudiante_id: string
          fecha_inscripcion?: string
          id?: string
          vence_en?: string | null
        }
        Update: {
          codigo?: string
          curso_id?: string
          estado?: Database["public"]["Enums"]["estado_inscripcion"]
          estudiante_id?: string
          fecha_inscripcion?: string
          id?: string
          vence_en?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inscripciones_curso_id_fkey"
            columns: ["curso_id"]
            isOneToOne: false
            referencedRelation: "cursos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inscripciones_estudiante_id_fkey"
            columns: ["estudiante_id"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
        ]
      }
      insignias_obtenidas: {
        Row: {
          codigo: string
          estudiante_id: string
          obtenida_en: string
        }
        Insert: {
          codigo: string
          estudiante_id: string
          obtenida_en?: string
        }
        Update: {
          codigo?: string
          estudiante_id?: string
          obtenida_en?: string
        }
        Relationships: [
          {
            foreignKeyName: "insignias_obtenidas_estudiante_id_fkey"
            columns: ["estudiante_id"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
        ]
      }
      intentos_evaluacion: {
        Row: {
          evaluacion_id: number
          fecha: string
          id: number
          inscripcion_id: string
          numero_intento: number
          puntaje_obtenido: number | null
          respuestas: Json
        }
        Insert: {
          evaluacion_id: number
          fecha?: string
          id?: never
          inscripcion_id: string
          numero_intento: number
          puntaje_obtenido?: number | null
          respuestas?: Json
        }
        Update: {
          evaluacion_id?: number
          fecha?: string
          id?: never
          inscripcion_id?: string
          numero_intento?: number
          puntaje_obtenido?: number | null
          respuestas?: Json
        }
        Relationships: [
          {
            foreignKeyName: "intentos_evaluacion_evaluacion_id_fkey"
            columns: ["evaluacion_id"]
            isOneToOne: false
            referencedRelation: "evaluaciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "intentos_evaluacion_inscripcion_id_fkey"
            columns: ["inscripcion_id"]
            isOneToOne: false
            referencedRelation: "inscripciones"
            referencedColumns: ["id"]
          },
        ]
      }
      mensajes: {
        Row: {
          autor_id: string
          conversacion_id: number
          enviado_en: string
          id: number
          leido_en: string | null
          texto: string
        }
        Insert: {
          autor_id: string
          conversacion_id: number
          enviado_en?: string
          id?: never
          leido_en?: string | null
          texto: string
        }
        Update: {
          autor_id?: string
          conversacion_id?: number
          enviado_en?: string
          id?: never
          leido_en?: string | null
          texto?: string
        }
        Relationships: [
          {
            foreignKeyName: "mensajes_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mensajes_conversacion_id_fkey"
            columns: ["conversacion_id"]
            isOneToOne: false
            referencedRelation: "conversaciones"
            referencedColumns: ["id"]
          },
        ]
      }
      modulos: {
        Row: {
          curso_id: string
          descripcion: string | null
          id: number
          orden: number
          titulo: string
        }
        Insert: {
          curso_id: string
          descripcion?: string | null
          id?: never
          orden?: number
          titulo: string
        }
        Update: {
          curso_id?: string
          descripcion?: string | null
          id?: never
          orden?: number
          titulo?: string
        }
        Relationships: [
          {
            foreignKeyName: "modulos_curso_id_fkey"
            columns: ["curso_id"]
            isOneToOne: false
            referencedRelation: "cursos"
            referencedColumns: ["id"]
          },
        ]
      }
      notas_video: {
        Row: {
          contenido_id: number
          creado_en: string
          estudiante_id: string
          id: number
          segundo: number
          texto: string
        }
        Insert: {
          contenido_id: number
          creado_en?: string
          estudiante_id?: string
          id?: never
          segundo: number
          texto: string
        }
        Update: {
          contenido_id?: number
          creado_en?: string
          estudiante_id?: string
          id?: never
          segundo?: number
          texto?: string
        }
        Relationships: [
          {
            foreignKeyName: "notas_video_contenido_id_fkey"
            columns: ["contenido_id"]
            isOneToOne: false
            referencedRelation: "contenidos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notas_video_estudiante_id_fkey"
            columns: ["estudiante_id"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notificaciones: {
        Row: {
          push_procesada_en: string | null
          enlace: string | null
          fecha_envio: string
          id: number
          leida: boolean
          mensaje: string
          tipo: Database["public"]["Enums"]["tipo_notificacion"]
          usuario_id: string
        }
        Insert: {
          push_procesada_en?: string | null
          enlace?: string | null
          fecha_envio?: string
          id?: never
          leida?: boolean
          mensaje: string
          tipo?: Database["public"]["Enums"]["tipo_notificacion"]
          usuario_id: string
        }
        Update: {
          push_procesada_en?: string | null
          enlace?: string | null
          fecha_envio?: string
          id?: never
          leida?: boolean
          mensaje?: string
          tipo?: Database["public"]["Enums"]["tipo_notificacion"]
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notificaciones_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pagos: {
        Row: {
          cupon_id: number | null
          datos_facturacion: Json
          estado: Database["public"]["Enums"]["estado_pago"]
          fecha_pago: string | null
          id: string
          inscripcion_id: string
          medio: string | null
          metodo: Database["public"]["Enums"]["metodo_pago"]
          monto: number
          numero_operacion: string | null
          observacion: string | null
          orden_pasarela: string | null
          referencia_pasarela: string | null
          reportado_en: string | null
          respuesta_pasarela: Json | null
          voucher_ruta: string | null
        }
        Insert: {
          cupon_id?: number | null
          datos_facturacion?: Json
          estado?: Database["public"]["Enums"]["estado_pago"]
          fecha_pago?: string | null
          id?: string
          inscripcion_id: string
          medio?: string | null
          metodo: Database["public"]["Enums"]["metodo_pago"]
          monto: number
          numero_operacion?: string | null
          observacion?: string | null
          orden_pasarela?: string | null
          referencia_pasarela?: string | null
          reportado_en?: string | null
          respuesta_pasarela?: Json | null
          voucher_ruta?: string | null
        }
        Update: {
          cupon_id?: number | null
          datos_facturacion?: Json
          estado?: Database["public"]["Enums"]["estado_pago"]
          fecha_pago?: string | null
          id?: string
          inscripcion_id?: string
          medio?: string | null
          metodo?: Database["public"]["Enums"]["metodo_pago"]
          monto?: number
          numero_operacion?: string | null
          observacion?: string | null
          orden_pasarela?: string | null
          referencia_pasarela?: string | null
          reportado_en?: string | null
          respuesta_pasarela?: Json | null
          voucher_ruta?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pagos_cupon_id_fkey"
            columns: ["cupon_id"]
            isOneToOne: false
            referencedRelation: "cupones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagos_inscripcion_id_fkey"
            columns: ["inscripcion_id"]
            isOneToOne: true
            referencedRelation: "inscripciones"
            referencedColumns: ["id"]
          },
        ]
      }
      perfiles: {
        Row: {
          ranking_visible: boolean
          push_categorias: string[]
          actualizado_en: string
          apellidos: string
          avatar_url: string | null
          biografia: string | null
          canal_notificacion: "AMBOS" | "CORREO" | "IN_APP"
          certificaciones: string | null
          correo: string
          documento: string | null
          especialidad: string | null
          estado: boolean
          fecha_nacimiento: string | null
          fecha_registro: string
          id: string
          nombres: string
          privacidad_aceptada_en: string | null
          privacidad_version: string | null
          rol: Database["public"]["Enums"]["rol_usuario"]
          telefono: string | null
        }
        Insert: {
          ranking_visible?: boolean
          push_categorias?: string[]
          actualizado_en?: string
          apellidos?: string
          avatar_url?: string | null
          biografia?: string | null
          canal_notificacion?: "AMBOS" | "CORREO" | "IN_APP"
          certificaciones?: string | null
          correo: string
          documento?: string | null
          especialidad?: string | null
          estado?: boolean
          fecha_nacimiento?: string | null
          fecha_registro?: string
          id: string
          nombres?: string
          privacidad_aceptada_en?: string | null
          privacidad_version?: string | null
          rol?: Database["public"]["Enums"]["rol_usuario"]
          telefono?: string | null
        }
        Update: {
          ranking_visible?: boolean
          push_categorias?: string[]
          actualizado_en?: string
          apellidos?: string
          avatar_url?: string | null
          biografia?: string | null
          canal_notificacion?: "AMBOS" | "CORREO" | "IN_APP"
          certificaciones?: string | null
          correo?: string
          documento?: string | null
          especialidad?: string | null
          estado?: boolean
          fecha_nacimiento?: string | null
          fecha_registro?: string
          id?: string
          nombres?: string
          privacidad_aceptada_en?: string | null
          privacidad_version?: string | null
          rol?: Database["public"]["Enums"]["rol_usuario"]
          telefono?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "perfiles_rol_fkey"
            columns: ["rol"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["codigo"]
          },
        ]
      }
      plantillas_curso: {
        Row: {
          autor_id: string | null
          creado_en: string
          curso_origen_id: string | null
          datos: Json
          descripcion: string | null
          estructura: Json
          id: number
          nombre: string
        }
        Insert: {
          autor_id?: string | null
          creado_en?: string
          curso_origen_id?: string | null
          datos?: Json
          descripcion?: string | null
          estructura?: Json
          id?: never
          nombre: string
        }
        Update: {
          autor_id?: string | null
          creado_en?: string
          curso_origen_id?: string | null
          datos?: Json
          descripcion?: string | null
          estructura?: Json
          id?: never
          nombre?: string
        }
        Relationships: [
          {
            foreignKeyName: "plantillas_curso_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plantillas_curso_curso_origen_id_fkey"
            columns: ["curso_origen_id"]
            isOneToOne: false
            referencedRelation: "cursos"
            referencedColumns: ["id"]
          },
        ]
      }
      push_suscripciones: {
        Row: {
          agente: string | null
          auth: string
          creado_en: string
          endpoint: string
          id: number
          p256dh: string
          ultimo_envio: string | null
          usuario_id: string
        }
        Insert: {
          agente?: string | null
          auth: string
          creado_en?: string
          endpoint: string
          id?: never
          p256dh: string
          ultimo_envio?: string | null
          usuario_id?: string
        }
        Update: {
          agente?: string | null
          auth?: string
          creado_en?: string
          endpoint?: string
          id?: never
          p256dh?: string
          ultimo_envio?: string | null
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_suscripciones_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
        ]
      }
      recordatorios_enviados: {
        Row: {
          enviado_en: string
          id: number
          referencia_id: number
          tipo_evento: "SESION_1H" | "EVALUACION_24H" | "SESION_1H_CORREO" | "EVALUACION_24H_CORREO"
          usuario_id: string
        }
        Insert: {
          enviado_en?: string
          id?: never
          referencia_id: number
          tipo_evento: "SESION_1H" | "EVALUACION_24H" | "SESION_1H_CORREO" | "EVALUACION_24H_CORREO"
          usuario_id: string
        }
        Update: {
          enviado_en?: string
          id?: never
          referencia_id?: number
          tipo_evento?: "SESION_1H" | "EVALUACION_24H" | "SESION_1H_CORREO" | "EVALUACION_24H_CORREO"
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "recordatorios_enviados_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
        ]
      }
      preguntas: {
        Row: {
          enunciado: string
          evaluacion_id: number
          id: number
          opciones: Json
          puntaje: number
          respuesta_correcta: string
        }
        Insert: {
          enunciado: string
          evaluacion_id: number
          id?: never
          opciones?: Json
          puntaje?: number
          respuesta_correcta: string
        }
        Update: {
          enunciado?: string
          evaluacion_id?: number
          id?: never
          opciones?: Json
          puntaje?: number
          respuesta_correcta?: string
        }
        Relationships: [
          {
            foreignKeyName: "preguntas_evaluacion_id_fkey"
            columns: ["evaluacion_id"]
            isOneToOne: false
            referencedRelation: "evaluaciones"
            referencedColumns: ["id"]
          },
        ]
      }
      progreso: {
        Row: {
          actualizado_en: string
          inscripcion_id: string
          lecciones_completadas: number
          porcentaje: number
          total_lecciones: number
        }
        Insert: {
          actualizado_en?: string
          inscripcion_id: string
          lecciones_completadas?: number
          porcentaje?: number
          total_lecciones?: number
        }
        Update: {
          actualizado_en?: string
          inscripcion_id?: string
          lecciones_completadas?: number
          porcentaje?: number
          total_lecciones?: number
        }
        Relationships: [
          {
            foreignKeyName: "progreso_inscripcion_id_fkey"
            columns: ["inscripcion_id"]
            isOneToOne: true
            referencedRelation: "inscripciones"
            referencedColumns: ["id"]
          },
        ]
      }
      reembolsos: {
        Row: {
          estado: Database["public"]["Enums"]["estado_reembolso"]
          fecha_solicitud: string
          id: number
          monto: number
          motivo: string
          pago_id: string
        }
        Insert: {
          estado?: Database["public"]["Enums"]["estado_reembolso"]
          fecha_solicitud?: string
          id?: never
          monto: number
          motivo: string
          pago_id: string
        }
        Update: {
          estado?: Database["public"]["Enums"]["estado_reembolso"]
          fecha_solicitud?: string
          id?: never
          monto?: number
          motivo?: string
          pago_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reembolsos_pago_id_fkey"
            columns: ["pago_id"]
            isOneToOne: false
            referencedRelation: "pagos"
            referencedColumns: ["id"]
          },
        ]
      }
      roles_temporales: {
        Row: {
          aplicado_en: string | null
          creado_en: string
          creado_por: string | null
          desde: string
          estado: string
          hasta: string
          id: number
          motivo: string
          revertido_en: string | null
          rol: Database["public"]["Enums"]["rol_usuario"]
          rol_anterior: Database["public"]["Enums"]["rol_usuario"] | null
          usuario_id: string
        }
        Insert: {
          aplicado_en?: string | null
          creado_en?: string
          creado_por?: string | null
          desde: string
          estado?: string
          hasta: string
          id?: never
          motivo: string
          revertido_en?: string | null
          rol?: Database["public"]["Enums"]["rol_usuario"]
          rol_anterior?: Database["public"]["Enums"]["rol_usuario"] | null
          usuario_id: string
        }
        Update: {
          aplicado_en?: string | null
          creado_en?: string
          creado_por?: string | null
          desde?: string
          estado?: string
          hasta?: string
          id?: never
          motivo?: string
          revertido_en?: string | null
          rol?: Database["public"]["Enums"]["rol_usuario"]
          rol_anterior?: Database["public"]["Enums"]["rol_usuario"] | null
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "roles_temporales_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
        ]
      }
      registro_actividad: {
        Row: {
          accion: string
          detalle: Json | null
          direccion_ip: unknown
          fecha_hora: string
          id: number
          usuario_id: string | null
        }
        Insert: {
          accion: string
          detalle?: Json | null
          direccion_ip?: unknown
          fecha_hora?: string
          id?: never
          usuario_id?: string | null
        }
        Update: {
          accion?: string
          detalle?: Json | null
          direccion_ip?: unknown
          fecha_hora?: string
          id?: never
          usuario_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "registro_actividad_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
        ]
      }
      resenas: {
        Row: {
          actualizada_en: string
          creada_en: string
          curso_id: string
          estrellas: number
          estudiante_id: string
          id: number
          inscripcion_id: string
          oculta: boolean
          texto: string | null
        }
        Insert: {
          actualizada_en?: string
          creada_en?: string
          curso_id: string
          estrellas: number
          estudiante_id: string
          id?: never
          inscripcion_id: string
          oculta?: boolean
          texto?: string | null
        }
        Update: {
          actualizada_en?: string
          creada_en?: string
          curso_id?: string
          estrellas?: number
          estudiante_id?: string
          id?: never
          inscripcion_id?: string
          oculta?: boolean
          texto?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "resenas_curso_id_fkey"
            columns: ["curso_id"]
            isOneToOne: false
            referencedRelation: "cursos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "resenas_estudiante_id_fkey"
            columns: ["estudiante_id"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "resenas_inscripcion_id_fkey"
            columns: ["inscripcion_id"]
            isOneToOne: true
            referencedRelation: "inscripciones"
            referencedColumns: ["id"]
          },
        ]
      }
      roles: {
        Row: {
          codigo: Database["public"]["Enums"]["rol_usuario"]
          descripcion: string | null
          nombre: string
        }
        Insert: {
          codigo: Database["public"]["Enums"]["rol_usuario"]
          descripcion?: string | null
          nombre: string
        }
        Update: {
          codigo?: Database["public"]["Enums"]["rol_usuario"]
          descripcion?: string | null
          nombre?: string
        }
        Relationships: []
      }
      sesiones: {
        Row: {
          curso_id: string
          duracion_minutos: number
          enlace_virtual: string | null
          fecha: string
          hora_inicio: string
          id: number
          modalidad: Database["public"]["Enums"]["tipo_sesion"]
        }
        Insert: {
          curso_id: string
          duracion_minutos?: number
          enlace_virtual?: string | null
          fecha: string
          hora_inicio: string
          id?: never
          modalidad?: Database["public"]["Enums"]["tipo_sesion"]
        }
        Update: {
          curso_id?: string
          duracion_minutos?: number
          enlace_virtual?: string | null
          fecha?: string
          hora_inicio?: string
          id?: never
          modalidad?: Database["public"]["Enums"]["tipo_sesion"]
        }
        Relationships: [
          {
            foreignKeyName: "sesiones_curso_id_fkey"
            columns: ["curso_id"]
            isOneToOne: false
            referencedRelation: "cursos"
            referencedColumns: ["id"]
          },
        ]
      }
      visualizaciones: {
        Row: {
          actualizado_en: string
          contenido_id: number
          inscripcion_id: string
          segundos: number
        }
        Insert: {
          actualizado_en?: string
          contenido_id: number
          inscripcion_id: string
          segundos?: number
        }
        Update: {
          actualizado_en?: string
          contenido_id?: number
          inscripcion_id?: string
          segundos?: number
        }
        Relationships: [
          {
            foreignKeyName: "visualizaciones_contenido_id_fkey"
            columns: ["contenido_id"]
            isOneToOne: false
            referencedRelation: "contenidos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visualizaciones_inscripcion_id_fkey"
            columns: ["inscripcion_id"]
            isOneToOne: false
            referencedRelation: "inscripciones"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      calificacion_cursos: {
        Args: { p_ids: string[] }
        Returns: {
          cantidad: number
          curso_id: string
          promedio: number
        }[]
      }
      cupo_disponible: { Args: { p_curso: string }; Returns: number }
      cumple_prerrequisito: {
        Args: { p_estudiante: string; p_curso: string }
        Returns: boolean
      }
      cupos_disponibles: {
        Args: { p_cursos: string[] }
        Returns: {
          cupo_disponible: number
          curso_id: string
        }[]
      }
      es_admin: { Args: never; Returns: boolean }
      finalizar_reembolso: { Args: { p_reembolso: number; p_actor: string }; Returns: boolean }
      instructores_publicos: {
        Args: { p_ids: string[] }
        Returns: {
          apellidos: string
          avatar_url: string
          biografia: string
          certificaciones: string
          especialidad: string
          id: string
          nombres: string
        }[]
      }
      marcar_leidos: { Args: { p_conversacion: number }; Returns: number }
      resenas_publicas: {
        Args: { p_curso: string; p_limite?: number }
        Returns: {
          autor: string
          estrellas: number
          fecha: string
          texto: string
        }[]
      }
      testimonios_publicos: {
        Args: { p_limite?: number }
        Returns: {
          autor: string
          curso: string
          curso_slug: string
          estrellas: number
          fecha: string
          texto: string
        }[]
      }
      responder_encuesta: { Args: { p_envio: number; p_respuestas: Json }; Returns: undefined }
      programar_rol_temporal: { Args: { p_usuario: string; p_desde: string; p_hasta: string; p_motivo: string }; Returns: number }
      cancelar_rol_temporal: { Args: { p_id: number }; Returns: undefined }
      registrar_visualizacion: { Args: { p_contenido: number; p_segundos: number }; Returns: undefined }
      mis_puntos: {
        Args: never
        Returns: { curso_id: string; curso: string; lecciones: number; evaluaciones_aprobadas: number; evaluaciones_rendidas: number; asistencias: number; certificado: boolean; puntos: number }[]
      }
      ranking: {
        Args: { p_curso?: string | null; p_limite?: number }
        Returns: { semana: string; posicion: number; nombre: string; puntos: number; insignias: number; propio: boolean }[]
      }
      registrar_suscripcion_push: { Args: { p_endpoint: string; p_p256dh: string; p_auth: string; p_agente: string }; Returns: undefined }
      registrar_matricula: {
        Args: { p_estudiante: string; p_curso: string; p_metodo: Database["public"]["Enums"]["metodo_pago"]; p_cupon: string; p_monto: number; p_facturacion: Json }
        Returns: { inscripcion_id: string; codigo: string; vence_en: string | null; pago_id: string; monto: number; cupon_id: number | null }[]
      }
      horarios_publicos: {
        Args: { p_cursos: string[] }
        Returns: { id: number; curso_id: string; fecha: string; hora_inicio: string; duracion_minutos: number; modalidad: Database["public"]["Enums"]["tipo_sesion"] }[]
      }
      temario_publico: {
        Args: { p_curso: string }
        Returns: {
          modulo_id: number
          modulo_titulo: string
          modulo_descripcion: string | null
          modulo_orden: number
          contenido_id: number | null
          contenido_titulo: string | null
          contenido_orden: number | null
        }[]
      }
      iniciar_evaluacion: {
        Args: { p_estudiante: string; p_evaluacion: number }
        Returns: { numero_intento: number; vence_en: string | null; servidor_en: string }[]
      }
      entregar_evaluacion: {
        Args: { p_estudiante: string; p_evaluacion: number; p_intento: number; p_respuestas: Json }
        Returns: { puntaje: number; total: number; correctas: number; preguntas: number; intentos_restantes: number; fuera_de_plazo: boolean }[]
      }
      resultado_academico: {
        Args: { p_inscripciones: string[] }
        Returns: {
          asistencia: number
          completados: number
          contenidos: number
          evaluaciones: number
          inscripcion_id: string
          nota_final: number
          presentes: number
          progreso: number
          rendidas: number
          sesiones: number
        }[]
      }
      verificar_certificado: {
        Args: { p_codigo: string }
        Returns: {
          codigo_unico: string
          curso: string
          duracion_horas: number
          estudiante: string
          fecha_emision: string
          instructor: string
          nota_final: number
        }[]
      }
    }
    Enums: {
      aspecto_encuesta: "CONTENIDO" | "INSTRUCTOR" | "PLATAFORMA" | "GENERAL"
      estado_asistencia: "PRESENTE" | "AUSENTE" | "TARDANZA" | "JUSTIFICADA"
      estado_curso: "BORRADOR" | "PUBLICADO" | "DESPUBLICADO"
      estado_inscripcion: "PENDIENTE" | "CONFIRMADA" | "CANCELADA"
      estado_pago:
        | "PENDIENTE"
        | "APROBADO"
        | "RECHAZADO"
        | "REEMBOLSADO"
        | "VENCIDO"
      estado_reembolso: "SOLICITADO" | "APROBADO" | "RECHAZADO" | "PROCESADO"
      metodo_pago: "CULQI" | "IZIPAY" | "NIUBIZ" | "YAPE" | "PLIN"
      modalidad_curso: "PRESENCIAL" | "VIRTUAL" | "SEMIPRESENCIAL"
      nivel_curso: "BASICO" | "INTERMEDIO" | "AVANZADO"
      rol_usuario: "administrador" | "instructor" | "estudiante"
      tipo_comprobante: "BOLETA" | "FACTURA"
      tipo_contenido: "PDF" | "VIDEO" | "ENLACE"
      tipo_notificacion: "CORREO" | "IN_APP"
      tipo_sesion: "VIRTUAL" | "ASINCRONA"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      aspecto_encuesta: ["CONTENIDO", "INSTRUCTOR", "PLATAFORMA", "GENERAL"],
      estado_asistencia: ["PRESENTE", "AUSENTE", "TARDANZA", "JUSTIFICADA"],
      estado_curso: ["BORRADOR", "PUBLICADO", "DESPUBLICADO"],
      estado_inscripcion: ["PENDIENTE", "CONFIRMADA", "CANCELADA"],
      estado_pago: [
        "PENDIENTE",
        "APROBADO",
        "RECHAZADO",
        "REEMBOLSADO",
        "VENCIDO",
      ],
      estado_reembolso: ["SOLICITADO", "APROBADO", "RECHAZADO", "PROCESADO"],
      metodo_pago: ["CULQI", "IZIPAY", "NIUBIZ", "YAPE", "PLIN"],
      modalidad_curso: ["PRESENCIAL", "VIRTUAL", "SEMIPRESENCIAL"],
      nivel_curso: ["BASICO", "INTERMEDIO", "AVANZADO"],
      rol_usuario: ["administrador", "instructor", "estudiante"],
      tipo_comprobante: ["BOLETA", "FACTURA"],
      tipo_contenido: ["PDF", "VIDEO", "ENLACE"],
      tipo_notificacion: ["CORREO", "IN_APP"],
      tipo_sesion: ["VIRTUAL", "ASINCRONA"],
    },
  },
} as const
