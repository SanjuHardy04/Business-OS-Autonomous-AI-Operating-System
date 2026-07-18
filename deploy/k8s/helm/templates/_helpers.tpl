{{- define "business-os.labels" -}}
app.kubernetes.io/part-of: business-os
app.kubernetes.io/managed-by: helm
app.kubernetes.io/instance: {{ .Release.Name }}
{{- with .Values.global.labels }}
{{ toYaml . }}
{{- end }}
{{- end -}}

{{- define "business-os.image" -}}
{{ .Values.image.repository }}:{{ .Values.image.tag }}
{{- end -}}

{{- define "business-os.agent-env" -}}
envFrom:
  - configMapRef:
      name: {{ .Values.configMap.name }}
  - secretRef:
      name: {{ .Values.secrets.name }}
env:
  - name: AGENT_ID
    value: {{ .name }}
{{- end -}}

{{- define "business-os.probes" -}}
livenessProbe:
  httpGet:
    path: /health
    port: 3001
  initialDelaySeconds: 40
  periodSeconds: 30
  timeoutSeconds: 10
  failureThreshold: 3
readinessProbe:
  httpGet:
    path: /health
    port: 3001
  initialDelaySeconds: 10
  periodSeconds: 10
  timeoutSeconds: 5
  failureThreshold: 3
{{- end -}}

{{- define "business-os.agent-volume" -}}
volumeMounts:
  - name: data
    mountPath: /root/.business-os
{{- end -}}

{{- define "business-os.agent-pod-spec" -}}
serviceAccountName: {{ .sa }}
terminationGracePeriodSeconds: 60
containers:
  - name: agent
    image: "{{ $.Values.agents.image.repository }}:{{ $.Values.agents.image.tag }}"
    imagePullPolicy: {{ $.Values.agents.image.pullPolicy }}
    ports:
      - containerPort: 3001
        protocol: TCP
        name: http
    {{- include "business-os.agent-env" . | nindent 4 }}
    {{- include "business-os.probes" . | nindent 4 }}
    resources:
{{ toYaml .resources | indent 6 }}
volumes:
  - name: data
    persistentVolumeClaim:
      claimName: {{ $.Values.pvc.name }}
{{- end -}}
