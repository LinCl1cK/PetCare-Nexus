# syntax=docker/dockerfile:1

# ---- Stage 1: build the Spring Boot JAR ----
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /workspace

# Resolve dependencies first so this layer is cached until pom.xml changes.
COPY pom.xml ./
RUN mvn -B -q dependency:go-offline

COPY src ./src
RUN mvn -B -DskipTests clean package \
    && cp target/*.jar /workspace/app.jar

# ---- Stage 2: minimal runtime image ----
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app

RUN addgroup -S spring && adduser -S spring -G spring
COPY --from=build --chown=spring:spring /workspace/app.jar app.jar
USER spring

EXPOSE 8080

# Cloud Run injects PORT; shell form is required so ${PORT} expands. exec keeps the JVM as PID 1.
ENTRYPOINT ["sh", "-c", "exec java -Dserver.port=${PORT:-8080} -jar app.jar"]
